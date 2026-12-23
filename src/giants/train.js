import { frame, joint } from './shape.js'
import { clamp } from '../rules.js'
const iron=0x253443,red=0xb43726,brass=0xf1ac51, green=0x20605a

function engine(b,t,smoke) {
  b.put('flue',0,.37,-1.14,3.7,7,3.7,iron,0,Math.PI/2)
  for(const z of [-4.49,-2.3,.14]) b.put('flue',0,.37,z,3.85,.23,3.85,brass,0,Math.PI/2)
  b.put('flue',0,.37,-4.75,2.77,.44,2.77,red,0,Math.PI/2)
  b.put('flue',0,.37,-5,1.15,.19,1.15,brass,0,Math.PI/2)
  b.put('flue',0,2.83,-3,1.41,2.73,1.41,iron)
  b.put('rock',0,4,-3,2.01,1.51,2.01,iron,0,Math.PI)
  b.put('flue',0,4.81,-3,2.4,.32,2.4,brass)
  b.put('box',0,.92,3.85,4.45,4.6,4.19,green)
  b.put('box',0,1.68,3.85,4.53,1.74,3.1,0xedd592)
  b.put('box',0,3.33,3.8,5.1,.54,5.25,iron)
  if(!b.collision && smoke) for(let i=0;i<6;i++) {
    const u=(t*.48+i/6)%1
    b.put('stone',Math.sin(i+t)*u,5+u*5,-3+8*u*u,1+u*2,1+u,1+u*2,0xcac1af,i)
  }
}
function coach(b,i) {
  const paint=i%2?0x9a3c26:green
  b.put('box',0,.55,0,4.32,4.2,11.12,paint)
  b.put('box',0,.81,0,4.41,2.31,10.97,0xfbd18a)
  for(let j=-2;j<=2;j++) b.put('box',0,.94,j*2.12,4.5,1.69,1.69,iron)
  b.put('box',0,2.62,0,4.87,.58,11.66,iron)
}
export const train={
  type:'train',radius:34,center:3.25,lift:1.18,
  pose(o,t) { return {travel:o.derailed?0:6*Math.sin(t*.74),heave:o.derailed?-.89:0} },
  launch(wave,o,f,m,p) {
    f.car=clamp(Math.round((p.x-f.x)/12)+2,0,4)
    o.track??=[o.x,o.z]
  },
  draw(b,o,t,a) {
    const root=b.transform, f=a.flight
    if(!b.collision) {
      b.transform=frame(o.track?.[0]??o.x,0,o.track?.[1]??o.z,o.yaw)
      for(const s of [-1,1]) b.put('box',1.52*s,.105,0,.18,.19,93,iron)
      for(let i=-18;i<=18;i++) b.put('box',0,.051,i*2.54,4.67,.18,.56,0x704536)
    }
    for(let i=0;i<5;i++) {
      b.transform=root
      let turn=o.derailed?1.47:0, bend=0
      if(f) {
        const delay=Math.abs(i-f.car)*.102
        const u=clamp((a.u-delay)/(1-delay)), r=u*(1.4-.4*u)
        const lift=Math.sin(Math.PI*u)*(a.reduced?.25:1)
        const y=f.y+(o.y+2.36-f.y)*u+4*u*(1-u)*f.height
        b.transform=frame(f.x+f.dx*r,y,f.z+f.dz*r,o.yaw)
        turn+=(1.47-turn)*u+(f.spin?2*Math.PI*u:0)+lift*.39
        bend=(i-f.car)*lift*.19
      }
      joint(b,0,0,12*(i-2),bend,bend*.83,turn,()=>{
        b.put('box',0,-1.43,0,4.51,.86,11.94,red)
        for(const z of [-3.91,0,3.91]) {
          b.put('flue',0,-1.91,z,2.45,4.78,2.45,iron,0,0,Math.PI/2)
          b.put('flue',0,-1.91,z,1.46,4.93,1.46,red,0,0,Math.PI/2)
        }
        if(i===0) engine(b,t,!f && !a.reduced && !o.derailed)
        else coach(b,i)
      })
    }
    b.transform=root
  },
  land(o) { o.derailed=true },
}
