import { link, joint } from './shape.js'
import { elevation } from '../terrain.js'
export const elephant={
  type:'elephant',radius:7,center:3.55,lift:.9,
  pose(o,t,a) {
    return {travel:1.24*Math.sin(t*.7),heave:.085*Math.cos(t*3.8),pitch:a.turn+.25*a.lift,roll:.04*Math.sin(t*1.9)+.54*a.swing}
  },
  draw(b,o,t,a) {
    const hide=o.size<1?0x9a9191:0x788492,ear=0x606b80
    b.put('haunch',0,.12,0,4.8,4.63,7.3,hide)
    const tail=[.65*Math.sin(2*t),-2+a.lift,3.97+a.lift]
    link(b,[0,.85,3],tail,.22,ear)
    b.put('stone',...tail,.42,.9,.46,0x454456)
    for(const s of [-1,1]) for(const e of [-1,1]) {
      const k=t*1.9+s*1.57+e*.84, x=1.28*s,z=e*2.02
      const ground=elevation(o.tile.land,o.x+(x*Math.cos(o.yaw)+z*Math.sin(o.yaw))*o.size,
        o.z+(z*Math.cos(o.yaw)-x*Math.sin(o.yaw))*o.size)
      const y=-3.26+.35*Math.max(0,Math.sin(k))+Math.max(-.8,Math.min(.8,(ground-o.y)/o.size))*(1-a.lift)+1.13*a.lift
      const foot=[x+s*.41*a.lift,y,z+.56*Math.cos(k)+e*.66*a.lift]
      link(b,foot,[x,-.35,z],1.54,hide)
      b.put('flue',...foot,1.46,.62,1.46,ear)
    }
    joint(b,0,.46,-3.18,.12*Math.sin(t),.1*Math.sin(1.82*t)+.46*a.lift,0,()=>{
      b.put('haunch',0,0,0,3.83,4.04,3.55,hide)
      for(const s of [-1,1]) {
        b.put('tree',s*2.15,.22,.04,3.22,4.32,1,ear,s*(.39+.24*Math.sin(t*2)+.44*a.lift+.47*a.brace),0,-.26*s)
        b.put('stone',s*1.34,.18,-1.4,.34,.32,.43,0x27253a)
        if(o.size>=1) {
          const tip=[s*1.42,-1.41,-2.6]
          link(b,[s*.97,-.8,-1.07],tip,.46,0xffedc7)
          link(b,tip,[s*1.63,-.67,-3.68],.38,0xffedc7,'taper')
        }
      }
      let p=[0,.35,-1.36]
      for(let j=0;j<7;j++) {
        const bend=.4-.127*j+.33*Math.sin(2*t-j*.49)+a.lift*(.52+j*.28)
        const q=[.13*j*Math.sin(t*1.6-j*.26),p[1]-.57*Math.cos(bend),p[2]-.57*Math.sin(bend)]
        link(b,p,q,1.21-.12*j,hide)
        p=q
      }
    })
  },
}
