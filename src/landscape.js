import * as T from 'three'
import { hasFrozenWater } from './surface.js'
import { env, landingShader, lavaShader } from './graphics.js'
import { terrainFaces, TILE_TRIANGLES } from './terrain.js'
import { waveTexture, swellShader, oceanShader } from './ocean.js'
import { clamp, mix } from './rules.js'
import { visibilityShader } from './visibility.js'

const STRIDE = 10

// Bake facet lighting once per tile, independently of the prop batches.
export function bakeSurface(tile) {
  const data = new Float32Array(TILE_TRIANGLES * 3 * STRIDE)
  let offset = 0
  // The forest continues up the lower slopes. Expose stone according to
  // height and steepness instead of painting a straight biome boundary.
  const frozen = hasFrozenWater(tile.age)
  const dunes = tile.age < 3
  const sand = !frozen && tile.age < 6 && (tile.kind === 'beach' || tile.kind === 'sea')
  const green = tile.age < 5 && !frozen
  const ground = green && tile.kind === 'ridge' ? 0x689c51 : tile.color
  const rock = frozen ? 0x91b4ce : tile.age === 6 ? 0x68333e : 0xa66950
  const summit = tile.age === 6 ? 0xff7536 : frozen ? 0xf7ffff : 0xffcd91
  terrainFaces(tile.grid, (a, b, c) => {
    const u = b.x - a.x, v = b.y - a.y, w = b.z - a.z
    const s = c.x - a.x, t = c.y - a.y, r = c.z - a.z
    const nx = v*r - w*t, ny = w*s - u*r, nz = u*t - v*s
    const length = Math.sqrt(nx*nx + ny*ny + nz*nz)
    if (length < 1e-7) return
    const up = ny / length
    const sun = Math.max(0, (-.68*nx + .65*ny - .34*nz) / length)
    const shade = .51 + .27 * up + .42 * sun
    const steep = clamp((.92 - up) * 2.45)
    // Low raking light separates the amber crests from the red lee slopes.
    const light = clamp(.48 - (.82 * nz + .54 * nx) / length * 1.38)
    for (const p of [a, b, c]) {
      data[offset++] = p.x
      data[offset++] = p.y
      data[offset++] = p.z
      const cap = tile.grid.ridge ? clamp((p.y - 34) * .075) : 0
      const stoneWeight = tile.grid.ridge ? clamp(steep + (p.y - 12) * .038) : steep
      const cover = dunes ? p.sand : 0
      const warmth = cover ? clamp(light + .014 * (p.y - 5)) : 0
      for (let shift = 16; shift >= 0; shift -= 8) {
        const base = (ground >> shift) & 255, stone = (rock >> shift) & 255
        const color = mix(mix(base, stone, stoneWeight), (summit >> shift) & 255, cap)
        let lit = color * shade
        if (cover) {
          const dune = mix((0xbe5336 >> shift) & 255, (0xffdd83 >> shift) & 255, warmth)
          lit = mix(lit, dune, cover)
        }
        data[offset++] = lit / 255
      }
      data[offset++] = sand ? 1 : 2 * cover
      data[offset++] = tile.age >= 6 ? -42 : p.shore
      // Dry impact sites can reuse the otherwise idle flow coordinates.
      data[offset++] = tile.crater ? 128+(p.x-tile.crater.x)/tile.crater.s : tile.age >= 6 ? -1 : p.current
      data[offset++] = tile.crater ? (p.z-tile.crater.z)/tile.crater.s : p.across
    }
  })
  return data
}

// Keep all visible slopes in a single draw.
export class Landscape {
  constructor(scene) {
    const material = new T.ShaderMaterial({
      uniforms: { ...env, frozen: { value: false }, waves: { value: waveTexture() } },
      vertexShader: `
        uniform bool frozen;
        attribute vec4 tint;
        attribute float coast;
        attribute vec2 channel;
        varying vec2 stream;
        ${swellShader}
        varying vec3 world, rgb;
        varying float shore, sandCover;
        void main(){
          world=position;
          shore=coast;
          stream=channel;
          if(!frozen && coast>1.) world.y+=swell(position.xz,coast)*(channel.x<0. ? 1. : .12+.22*channel.x);
          rgb=tint.rgb;
          sandCover=tint.a;
          // Keep near-surface detail and the ice sheet at consistent depth
          // even after travelling thousands of units from the origin.
          gl_Position=projectionMatrix*(viewMatrix*vec4(world,1.));
        }`,
      fragmentShader: `
        varying vec3 world, rgb;
        varying vec2 stream;
        varying float shore, sandCover;
        uniform bool frozen;
        uniform vec3 haze, hero;
        uniform float blueHour, warp, age;
        ${visibilityShader}
        ${landingShader}
        ${oceanShader}
        ${lavaShader}
        void main(){
          vec3 mist=mix(haze,vec3(.29,.41,.59),blueHour);
          if(sandCover<0.){gl_FragColor=vec4(mist,1.);return;}
          float edge=edgeFade(world.xz-hero.xz);
          if(edge>0. && screenDoor()<edge) discard;
          float d=distance(world,cameraPosition);
          vec3 col=rgb;
          if(d<55. && shore< -7.){
            if(sandCover>1.){
              vec4 wind=texture2D(waves,world.xz/79.);
              float phase=dot(world.xz,vec2(2.8,8.4))+7.*wind.b+1.4*sin(world.x*.93+world.z*.45);
              float ripple=sin(phase)+.34*sin(2.*phase+.65);
              float detail=1.-smoothstep(9.,38.,d);
              col*=1.+(sandCover-1.)*(.14*(wind.b-.5)+detail*(.05*ripple+.14*sandGrain(world.xz)))
                      *(1.-smoothstep(32.,55.,d));
            }else if(sandCover>.5){
              vec4 dune=texture2D(waves,world.xz/54.);
              float ridge=sin(world.z*8.+world.x*3.1+6.*dune.b);
              float detail=1.-smoothstep(6.,22.,d);
              col*=1.+(.095*(dune.b-.5)+detail*(.024*ridge+.13*sandGrain(world.xz)))
                      *(1.-smoothstep(28.,55.,d));
            }else{
              vec2 uv=world.xz+world.y*vec2(.43,1.05);
              float grain=fract(sin(dot(mod(floor(uv*3.),251.),vec2(12.9898,78.233)))*43758.545);
              float layer=world.y+.23*sin(uv.y*.7)+.075*uv.x;
              float strata=sin(layer*5.);
              float band=fract(sin(floor(layer*1.55)*31.57)*1743.3);
              col*=1.+.23*(band-.5)*smoothstep(4.,13.,world.y)*(1.-smoothstep(28.,55.,d));
              col*=1.+(.23*(grain-.5)+.085*strata)*(1.-smoothstep(12.,55.,d));
            }
          }
          float glow=0.;
          if(age==6.){
            col=crust(world.xz,clock,glow)*(.74+.54*rgb.r);
            if(stream.x>0.){
              vec2 q=stream-vec2(128.,0.);
              float radius=length(q);
              float scar=1.-smoothstep(9.,14.,radius);
              vec3 face=normalize(cross(dFdx(world),dFdy(world)));
              float rake=clamp(.83+dot(face.xz,vec2(-1.64,-1.04)),.39,1.56);
              float core=max(abs(q.y),max(abs(.88*q.x+.51*q.y),abs(.88*q.x-.51*q.y)));
              float spoke=abs(sin(3.*atan(q.y,q.x+.0001)+.18*abs(radius-3.2)+.32));
              float split=(1.-smoothstep(.024,.082+fwidth(spoke),spoke))*(1.-smoothstep(2.,6.9,radius));
              float heat=max(split,1.-smoothstep(1.34,1.6,core));
              vec3 ash=mix(vec3(.42,.18,.137),vec3(.115,.068,.105),smoothstep(4.,8.,radius));
              ash=mix(ash,vec3(.16,.051,.061),1.-smoothstep(1.7,3.4,core));
              col=mix(col,ash*mix(rake,1.,smoothstep(5.,9.,radius)),scar);
              col+=heat*vec3(1.06,.265,.027)+vec3(.39,.044,0.)*(1.-smoothstep(0.,4.6,radius));
              glow=glow*(1.-scar)+heat*.66;
            }
          }else if(frozen && shore> -4.){
            // The ice sheet meets the snow at the same shoreline used for
            // contact. Grain is world-locked, with no moving foam or swell.
            vec4 frost=texture2D(waves,world.xz/32.);
            float depth=smoothstep(0.,23.,shore+frost.b*3.);
            vec3 ice=mix(vec3(.78,.92,.98),vec3(.19,.48,.67),depth);
            vec3 view=normalize(cameraPosition-world);
            vec3 ray=reflect(-view,normalize(vec3(.055*(frost.r-.5),1.,.055*(frost.g-.5))));
            float reflection=pow(1.-clamp(view.y,0.,1.),4.);
            ice=mix(ice,mix(low,high,clamp(ray.y,0.,1.)),.55*reflection);
            float glint=pow(max(0.,dot(ray,sun)),280.);
            ice+=vec3(.81,.94,1.)*(glint*.76+.28*(frost.b-.5)+.07*sandGrain(world.xz));
            col=mix(col,ice,smoothstep(-2.5,.75,shore+1.2*(frost.b-.5)));
            glow=glint*.55;
          }else if(!frozen && stream.x>=0. && shore> -12.){
            col=inlandWater(col,glow);
          }else if(!frozen && stream.x<0. && shore> -28.){
            vec3 coastColor=ocean(col,glow);
            col=mix(col,coastColor,smoothstep(-28.,-25.,shore));
          }
          if(d<55.){
            vec3 delta=world-hero;
            col+=vec3(.08,.24,.32)*blueHour/(1.+.12*dot(delta,delta))+landingLight(world);
          }
          float fog=smoothstep(10.,237.,d)+warp*.38*smoothstep(10.,83.,d)*(1.-smoothstep(83.,165.,d));
          col=mix(col,mist,clamp(max(edge,fog*.97+.16*smoothstep(0.,90.,d)),0.,1.));
          if(age!=6. && world.y< -1.) col=mist;
          gl_FragColor=vec4(col,1.-glow*(1.-smoothstep(12.,67.,d)));
        }`,
    })
    this.mesh = new T.Mesh(new T.BufferGeometry(), material)
    this.mesh.renderOrder = 1
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }
  sync(tiles, center = tiles[0]) {
    // City-only regions also need the same continuous haze below the road.
    this.mesh.visible = !!center
    if (!center) return
    this.mesh.material.uniforms.frozen.value = hasFrozenWater(center.age)
    const count = (tiles.length * TILE_TRIANGLES + 2) * 3 * STRIDE
    if (!this.buffer || count > this.buffer.array.length) {
      this.mesh.geometry.dispose()
      const g = this.mesh.geometry = new T.BufferGeometry()
      const size = STRIDE * 2 ** Math.ceil(Math.log2(count / STRIDE))
      const b = this.buffer = new T.InterleavedBuffer(new Float32Array(size), STRIDE)
      b.setUsage(T.DynamicDrawUsage)
      g.setAttribute('position', new T.InterleavedBufferAttribute(b, 3, 0))
      g.setAttribute('tint', new T.InterleavedBufferAttribute(b, 4, 3))
      g.setAttribute('coast', new T.InterleavedBufferAttribute(b, 1, 7))
      g.setAttribute('channel', new T.InterleavedBufferAttribute(b, 2, 8))
    }
    let offset = 0
    for (const tile of tiles) {
      tile.surface ??= bakeSurface(tile)
      this.buffer.array.set(tile.surface, offset)
      offset += tile.surface.length
    }
    // From high above a valley the edge of the streamed square is visible.
    // Extend the haze below sea level, behind the depth-tested scenery.
    const { x, z } = center
    for (const [u, v] of [[-1,-1], [-1,1], [1,-1], [1,1], [1,-1], [-1,1]]) {
      this.buffer.array.set([x + u * 900, center.age===6 ? -5 : -2, z + v * 900, 0, 0, 0, -1, -42, -1, 0], offset)
      offset += STRIDE
    }
    this.buffer.clearUpdateRanges()
    this.buffer.addUpdateRange(0, count)
    this.buffer.needsUpdate = true
    this.mesh.geometry.boundingSphere = null
    this.mesh.geometry.setDrawRange(0, count / STRIDE)
  }
}
