import { BufferGeometry, Float32BufferAttribute } from 'three'
import { clamp, random, SIZE } from './rules.js'
import { elevation, shoreDistance } from './terrain.js'

// Join polygon rings in a single flat-shaded instance, including a closed top.
// The lowest ring extends below the anchor so the base sinks into slopes.
function columns(sides, profile) {
  const points = []
  for (const levels of profile) {
    let last
    for (const [x, y, radius] of levels) {
      const rim = Array.from({ length: sides }, (_, i) => {
        const a = i * Math.PI * 2 / sides
        return [x + radius * Math.cos(a), y, radius * Math.sin(a)]
      })
      if (last) for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides
        points.push(...last[i], ...rim[i], ...last[j], ...last[j], ...rim[i], ...rim[j])
      }
      last = rim
    }
    for (let i = 1; i < sides - 1; i++) points.push(...last[0], ...last[i + 1], ...last[i])
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.computeVertexNormals()
  return g
}

const strata = [
  [[0,-.52,.76], [0,.12,.56], [.04,.34,.39], [0,.85,.32], [0,.89,.36], [0,1,.34]],
  [[-.33,-.32,.3], [-.29,.31,.21], [-.29,.67,.14]],
  [[.29,-.38,.37], [.29,.18,.25], [.31,.48,.15]],
]
export const mesa=columns(8,strata)
// The ledge is shared by the intact butte, the exposed stump and the
// airborne cap. Close the undersides that become visible in flight.
const ledge=strata[0].slice(0,4)
const chunks=[strata[0].slice(3),ledge.slice(1),strata[1].slice(1),strata[2].slice(1)]
const pivots=[[0,.925],[0,.49],[-.29,.49],[.3,.33]]
export const sandstone={mesaStump:columns(8,[ledge,...strata.slice(1)])}
for(const [i,profile] of chunks.entries()){
  const [x,y]=pivots[i]
  const [u,v]=profile[0]
  sandstone['stratum'+i]=columns(8,[[[u,v,0],...profile]]).translate(-x,-y,0)
}

export function splitMesa(world,o,p,dx,dz,side,reduced,collapse,direct=false){
  if(o.hit || (o.uncapped && !collapse))return
  const wave=world.pressure, r=random(o.x*13,o.z*31)
  const [,x,y,z,w,h,d,color,yaw]=o.parts[0]
  const force=(reduced?.52:1)*(.8+.35*clamp(p.v/90))
  const nx=-dz*side,nz=dx*side
  for(let i=o.uncapped?1:0;i<(collapse?4:1);i++){
    const [u,v]=pivots[i]
    const kick=(direct && i%2?-1:1)*(9+12*r())*force
    const drift=(4+r()*11)*force
    const slab=wave.chip(x+u*w*Math.cos(yaw),y+v*h,z-u*w*Math.sin(yaw),
      nx*kick+dx*drift,(7+r()*9)*force,nz*kick+dz*drift,w,h,d,color,r,y,'stratum'+i,true)
    slab.yaw=yaw
    slab.spin=0
    slab.turn=force*(i%2?-1:1)*(1.5+r()*2)
    slab.life=2.34
  }
  for(let i=0;i<(reduced?7:collapse?40:17);i++){
    const a=r()*Math.PI*2, vx=Math.cos(a),vz=Math.sin(a), kick=force*(6+r()*16)
    wave.fragment(x+vx*w*.31,y+h*(collapse?r()*.71:.85),z+vz*d*.31,
      (vx+nx*.55)*kick,r()*13*force,(vz+nz*.55)*kick,.28+r()**2*(collapse?2.6:1.2),'stone',
      i%3?color:0xdf9663,i,r,y)
  }
  if(collapse){
    o.hit=true
    wave.record?.(o)
    wave.impacts.hit(o,nx,nz,dx,dz,0,p.v,reduced)
  }else{
    o.uncapped=true
    o.h=.85*h
    o.parts[0][0]='mesaStump'
  }
  world.dirty=true
}

const arms = [
  [[0,-.09,.061], [0,.95,.058], [0,1,.026]],
  [[0,.25,.047], [-.16,.31,.048], [-.21,.38,.046], [-.21,.69,.047], [-.21,.73,.02]],
  [[0,.44,.048], [.14,.48,.046], [.18,.54,.044], [.18,.83,.042], [.18,.87,.018]],
]
export const cactus=columns(6,arms)
const joints=[[0,.45],[-.18,.49],[.16,.65]]
export const cactusPieces=Object.fromEntries(arms.map((arm,i)=>{
  const [x,y]=joints[i]
  return ['cactus'+i,columns(6,[arm]).translate(-x,-y,0)]
}))

// Each curved arm rotates about its own centre after the joint snaps.
export function snapCactus(world,o,p,dx,dz,side,reduced,direct=false){
  const wave=world.pressure, r=random(o.x*37,o.z*73)
  const [,x,y,z,h,,,color,yaw]=o.parts[0]
  const power=(.66+.58*clamp(p.v/74))*(reduced?.52:1)
  for(let i=0;i<3;i++){
    const [u,v]=joints[i], push=(direct && i===1 ? -side : side)*(7+6*i)*power
    const drift=(6+r()*9)*power
    const chip=wave.chip(x+u*h*Math.cos(yaw),y+v*h,z-u*h*Math.sin(yaw),
      dx*drift-dz*push,power*(6+3*i),dz*drift+dx*push,h,h,h,color,r,y,'cactus'+i)
    chip.yaw=yaw
    chip.spin=0
    chip.turn=(i===1?-1:1)*power*(3+i)
    chip.life=1.42
    chip.bounce=false
  }
  for(let i=0;i<(reduced?3:13);i++){
    const kick=side*power*(r()*19-4)
    wave.fragment(x,y+h*r(),z,dx*7-dz*kick,r()*10*power,dz*7+dx*kick,
      .08+r()*.19,'stone',i%3?color:0xbcd482,i,r,y)
  }
  o.hit=world.dirty=true
  wave.record?.(o)
  wave.impacts.hit(o,-dz*side,dx*side,dx,dz,0,p.v,reduced)
}

// A short, soft shadow sits on the local slope. Store it with the object
// so that breaking a cactus also clears its shadow.
function shadow(land, x, z, h) {
  const c = Math.cos(.45), s = Math.sin(.45)
  const y = elevation(land, x, z)
  const span = Math.min(2.4, h * .61)
  const slope = (elevation(land, x + c * span, z + s * span) - y) / span
  const cross = elevation(land, x - s * .5, z + c * .5) - elevation(land, x + s * .5, z - c * .5)
  const pitch = -Math.atan(cross), roll = Math.atan(slope * Math.cos(pitch))
  return ['sandShadow', x + c * span * .4, .035 + slope * span * .4, z + s * span * .4,
    span * 1.7 / Math.cos(roll), 1, .33 * h, 0x481e2b, -.45, pitch, roll]
}

export function desert(tile) {
  const { i, j, land, age } = tile
  const r = random(i + 19, j - 109)
  const ice = age === 3, lava = age === 6
  function place(type, x, z, w, h, d, color, angle) {
    const parts = [[type, x, 0, z, w, h, d, color, angle]]
    if (type === 'cactus') parts.push(shadow(land, x, z, h))
    tile.objects.push({
      type: type === 'stone' ? 'rock' : type, x, z, h, color, tile,
      w: type === 'cactus' ? w * .14 : w, d: type === 'cactus' ? d * .14 : d,
      hit: false, parts,
    })
  }
  // Keep a clear channel through the larger formations on the opening run.
  if (r() < .63) {
    const x = tile.x + (r() > .5 ? 1 : -1) * (19 + r() * 10)
    const z = tile.z + (r() - .5) * 53
    const h = 12 + r() * 21, w = 9 + r() * 11
    if (shoreDistance(land, x, z) < -25)
      place('mesa', x, z, w, h, w * .81, ice ? 0x99afc1 : lava ? 0x602d34 : 0xb35539, r() * Math.PI)
  }
  const formation = tile.objects[0]
  for (let k = 0; k < 43; k++) {
    const x = tile.x + (r() - .5) * (SIZE - 6), z = tile.z + (r() - .5) * (SIZE - 6)
    if (shoreDistance(land, x, z) > -14) continue
    if (formation && Math.hypot(x - formation.x, z - formation.z) < formation.w * .7) continue
    const angle = r() * Math.PI
    if (k < 10) {
      const h = 1.6 + r() * 3.9
      const color = r() < .5 ? 0x39745b : 0x568348
      if (!ice && age < 5 && elevation(land, x, z) < 9)
        place('cactus', x, z, h, h, h, color, angle)
    } else {
      const h = .14 + r() ** 3 * (k < 17 ? 2.1 : .65)
      const color = ice ? 0x9eaec1 : lava ? 0x502d30 : h > .7 ? 0x9f4630 : 0xc57c48
      if (h > .7) place('stone', x, z, h * 1.6, h, h * 1.3, color, angle)
      else tile.props.push(['stone', x, 0, z, h * 2.1, h, h, color, angle])
    }
  }
}
