import { hull, link, joint } from './shape.js'
import { Vector3 } from 'three'
import { random } from '../rules.js'
const red=0xc42421, gold=0xffbd32, green=0x21806a, timber=0x693222
export const prow=hull([[-22,.43,4.6,2],[-17,2.34,2,-1],[-12,3.38,1.5,-1.93],
  [11,3.38,1.5,-1.93],[17,2.32,2,-1],[22,.28,5,2.52]],8)
function oars(t,each) {
  for(const s of [-1,1]) for(let j=0;j<10;j++) {
    const k=t*3.39-j*.13,z=j*2.59-11.68
    each([s*2,1.83,z],[s*6.83,-.63+.85*Math.cos(k),z+2.4*Math.sin(k)])
  }
}
export const dragonboat={
  type:'dragonboat',radius:27,water:true,center:.45,mass:1.2,
  pose(o,t,a) {
    return {heave:.22*Math.cos(t*3.39),pitch:.54*a.lift,roll:a.turn+.46*a.swing,travel:3*Math.sin(t*.66)}
  },
  gust(wave,o,f,m) { this.launch(wave,o,f,m) },
  launch(wave,o,f,m) {
    if(o.lost) return
    const rng=random(o.x,o.z)
    oars(f.start+o.phase,([x,y,z])=>{
      const v=new Vector3(x,y,z).applyMatrix4(m)
      const power=f.reduced?.41:1
      const blade=wave.chip(v.x,v.y,v.z,(f.dx*.54+x*4)*power,(15+rng()*19)*power,
        (f.dz*.48+z*.72)*power,.33,5.63,.39,gold,rng,0,'box',true)
      blade.turn*=3*power
      blade.life=2.3
      blade.pitch=1.31
    })
    o.lost=true
  },
  draw(b,o,t,a) {
    b.put('prow',0,0,0,1,1,1,red)
    for(const s of [-1,1]) {
      b.put('box',s*2.78,.91,0,.4,.41,29,gold)
      for(let i=-4;i<=4;i++) b.put('stone',s*3.19,.1,i*2.67,.57,1.32,2.33,green)
      link(b,[0,2.72,18],[s*1.52,7.11,23],1.76,gold,'taper')
    }
    b.put('flue',0,2.63,-14.41,3.51,2.19,3.51,timber)
    b.put('flue',0,3.8,-14.41,3.64,.24,3.64,gold)
    if(!o.lost) oars(t,(start,end)=>{
      link(b,start,end,.27,timber,'box')
      b.put('box',...end,1.95,.25,.92,gold,Math.atan2(start[2]-end[2],end[0]))
    })
    joint(b,0,4.8,-21,.06*Math.sin(t),.18+.31*a.lift,0,()=>{
      b.put('haunch',0,0,0,4.13,4.69,4.43,green)
      b.put('box',0,-.15,-2.59,3,1.31,3.58,gold)
      b.put('box',0,-1.87,-2.38,2.67,.54,3.97,red,0,-.21)
      for(const s of [-1,1]) {
        link(b,[s*.94,1.41,.21],[s*2.58,4.34,3.2],.83,gold,'taper')
        link(b,[s*1.14,-.52,-3.79],[s*1.13,-1.57,-3.85],.39,0xfff7dd,'taper')
        b.put('stone',s*1.54,.83,-1.19,1.1,1.31,1.22,0xffefc4)
        b.put('stone',s*1.79,.82,-1.58,.67,.76,.65,0x202939)
        link(b,[s,0,-3.58],[s*4.2,.71,-2.21],.18,gold)
      }
    })
  },
}
