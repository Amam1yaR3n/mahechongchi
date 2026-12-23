import { hull, joint, link } from './shape.js'
const teal=0x1b6969, back=0x11484f, pale=0xb9d8b3
export const marine={
  mosabody:hull([[-10,2.36,1.93,-1.76],[-6,3.51,2.97,-2.69],[0,3.88,3.2,-3.21],
    [6,2.74,2.68,-2.17],[10,1.74,1.96,-1.65]],10,-.17),
  snout:hull([[-9,.92,.24,-.58],[-7,1.62,.87,-.71],[-3,2.52,1.76,-.8],[.5,2.61,1.94,-1.01]],8),
}
export const mosasaur={
  type:'mosasaur',water:true,center:.06,radius:27,mass:1.53,lift:1.19,
  pose(o,t,a) {
    return {travel:5*Math.sin(t*.57),heave:-1.8*a.brace+.61*Math.sin(t*1.77),
      pitch:.11*Math.sin(t*1.41)+1.18*a.lift,roll:a.turn+.29*a.swing,yaw:.14*Math.cos(t*1.97)}
  },
  draw(b,o,t,a) {
    b.put('mosabody',0,0,0,1,1,1,teal)
    for(let i=-3;i<=4;i++)
      b.put('stone',0,2.94-i*i*.062,i*1.74,2.08,1.77,1.91,back,.13,.41)
    for(const s of [-1,1]) {
      b.put('haunch',s*5.11,-1.18,-3.92,2.59,1.06,7.83,teal,s*.82,.15,s*.48*a.lift)
      b.put('haunch',s*3.46,-.83,7.34,2.34,1.08,6.1,teal,s*.65)
    }
    joint(b,0,0,-9.31,0,.09+.22*a.lift,0,()=>{
      b.put('snout',0,0,0,1,1,1,teal)
      for(const s of [-1,1]) {
        b.put('stone',s*2.38,.58,-2.26,.63,.68,.96,0xf8bb46)
        b.put('stone',s*2.58,.58,-2.34,.33,.47,.49,0x141633)
        for(let j=0;j<7;j++) {
          const x=s*(2.16-j*.19)
          link(b,[x,-.42,-2.39-j],[x,-1.34,-2.39-j],.45,0xffedcb,'taper')
        }
      }
      joint(b,0,-.94,-.43,0,-.13-.67*a.lift-.071*Math.sin(t*2.85),0,()=>{
        b.put('snout',0,-.3,.6,.91,.55,1,pale)
        b.put('haunch',0,.37,-4.11,2.69,.42,7.89,0xb65144)
      })
    })
    const bend=t*2.1
    joint(b,0,0,9.58,.49*Math.cos(bend),0,0,()=>{
      link(b,[0,0,0],[0,0,5.33],3.47,teal)
      joint(b,0,0,5.08,.73*Math.cos(bend-.81)-a.swing*.79,.34,0,()=>{
        link(b,[0,0,0],[0,0,5.6],2.66,teal)
        link(b,[0,0,5.1],[0,6.44,8.21],2.66,back,'taper',3.8)
        link(b,[0,0,5],[0,-4.09,8.82],1.81,teal,'taper',3.19)
      })
    })
  },
}
