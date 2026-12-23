import * as T from 'three'

// Each entry is a fixed sky direction, angular radius and palette.
// No sector coordinates, depth recycling or distance fades.
export function distantWorlds({zoom,reveal}) {
  const worlds=[
    [-.57,.31,-1,.031,0], [.53,-.36,-1,.024,1],
    [.29,.47,-1,.010,2], [-.27,-.41,-1,.013,3],
    [.92,.28,-.43,.022,3], [-1,-.17,-.55,.017,2],
    [-1,.47,.34,.028,1], [-1,-.45,.37,.023,0],
    [.35,.42,1,.029,1], [-.32,-.24,1,.021,3],
    [.8,-.12,.58,.017,2], [.95,.24,.32,.024,0],
    [.23,.98,.15,.021,2], [-.25,-1,-.16,.019,1],
  ]
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  geometry.instanceCount=worlds.length
  geometry.setAttribute('direction',new T.InstancedBufferAttribute(
    new Float32Array(worlds.flatMap(w=>w.slice(0,3))),3))
  geometry.setAttribute('style',new T.InstancedBufferAttribute(
    new Float32Array(worlds.flatMap(w=>w.slice(3))),2))
  const sky=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{zoom,reveal}, transparent:true, depthWrite:false, depthTest:false,
    premultipliedAlpha:true,
    vertexShader:`
      attribute vec3 direction;
      attribute vec2 style;
      uniform float zoom;
      varying vec2 disc;
      varying float kind;
      void main(){
        vec3 axis=normalize(direction);
        vec3 center=mat3(viewMatrix)*axis;
        vec3 up=mat3(viewMatrix)*normalize(vec3(-axis.x*axis.y,1.-axis.y*axis.y,-axis.z*axis.y));
        vec2 y=normalize(up.xy+vec2(0.,.00001));
        disc=position.xy*2.4;
        kind=style.y;
        vec2 p=mat2(y.y,-y.x,y)*disc;
        // Keep the same angular scale across the wide lens, including
        // its periphery. Zoom with the star field during entry.
        center.xy+=p*style.x*(-center.z);
        gl_Position=projectionMatrix*vec4(center*100.,1.);
        gl_Position.xy*=zoom;
      }`,
    fragmentShader:`
      varying vec2 disc;
      varying float kind;
      uniform float reveal;
      void main(){
        float d=length(disc), aa=max(.005,.65*fwidth(d));
        float cover=1.-smoothstep(1.-aa,1.+aa,d);
        vec3 n=vec3(disc,sqrt(max(0.,1.-d*d)));
        vec3 light=normalize(vec3(kind<.5 || kind>2.5 ? .84 : -.84,.42,-.46));
        float sun=dot(n,light);
        vec3 tint=kind<.5 ? vec3(1.,.83,.63) : kind<1.5 ? vec3(.51,.77,1.) :
                  kind<2.5 ? vec3(1.,.67,.5) : vec3(.63,.92,1.);
        float lit=smoothstep(-.1,.7,sun);
        float rim=exp(-abs(d-1.)*7.);
        vec3 color=tint*(.028+.31*lit+.075*sin(n.y*12.)*lit)*cover;
        color+=tint*rim*(.05+.29*lit);
        if(kind<.5){
          vec2 q=mat2(.94,-.342,.342,.94)*disc;
          float r=length(q*vec2(1.,4.3));
          float edge=max(.01,.5*fwidth(r));
          float ring=smoothstep(1.24-edge,1.24+edge,r)*(1.-smoothstep(2.-edge,2.+edge,r));
          color+=tint*.18*ring*(q.y<0. ? 1. : 1.-cover);
        }
        gl_FragColor=vec4(color,cover*.88)*reveal;
      }`,
  }))
  sky.renderOrder=-1
  sky.frustumCulled=false
  return sky
}
