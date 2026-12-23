import { joint, link } from './shape.js'
const skin=0x688276, shield=0x366566,ivory=0xffe1a2
export const triceratops={
  type:'triceratops',radius:14,center:3.93,mass:1.27,
  pose(o,t,a) {
    return {travel:1.61*Math.sin(.57*t),pitch:-a.turn-.32*a.lift,roll:.05*Math.cos(2.4*t)+.42*a.swing}
  },
  draw(b,o,t,a) {
    b.put('haunch',0,0,0,6.79,6.16,11.62,skin)
    b.put('haunch',0,-1.17,-.43,5.43,4.14,10.38,0x96a276)
    for(const s of [-1,1]) for(const e of [-1,1]) {
      const k=t*2.4+s*1.57+e*1.31,x=s*2.19,z=e*3.16
      const toe=[x+s*.41,-3.5+.42*Math.max(0,Math.sin(k))+1.16*a.lift,z+.74*Math.cos(k)-.91*a.lift]
      const knee=[x+s*.54,-2.01+.87*a.lift,z+e*(.54+.58*a.lift)]
      b.put('haunch',x,-.48,z,2.69,4.11,2.96,skin)
      link(b,[x,-.12,z],knee,2.15,skin)
      link(b,knee,toe,1.59,skin)
      b.put('rock',...toe,1.76,.91,1.96,shield)
    }
    joint(b,0,.28,4.2,.35*Math.sin(t*1.3)+.56*a.swing,.27-.62*a.lift,0,()=>{
      link(b,[0,0,0],[0,.02,7.64],3.83,skin,'taper')
    })
    joint(b,0,-.23,-5.47,.21*Math.cos(t),-.21+.2*Math.sin(t*1.2)+.52*a.lift-.26*a.brace,0,()=>{
      // The bony frill leans over the shoulders, behind both brow horns.
      joint(b,0,1.21,.02,0,.37,0,()=>{
        b.put('tree',0,0,0,8.75,8.24,1.62,shield)
        for(let j=-4;j<=4;j++) {
          const k=.41*j,x=3.87*Math.sin(k),y=3.89*Math.cos(k)
          link(b,[x*.76,y*.76,0],[x*1.24,y*1.22,0],1.01,ivory,'taper')
        }
        for(const s of [-1,1]) b.put('stone',s*1.97,1.48,-.66,2.37,3.02,.38,0xe7993e,0,0,-.44*s)
      })
      b.put('haunch',0,0,-1.38,5.11,4.77,4.14,skin)
      b.put('haunch',0,-.65,-3.82,3.48,2.82,3.82,skin)
      b.put('stone',0,-1.09,-5.23,2.61,1.94,2.32,shield)
      for(const s of [-1,1]) {
        b.put('stone',s*2.17,.29,-2.62,.63,.54,.68,0x201f22)
        link(b,[s*1.54,1.17,-1.82],[s*2.49,4.44,-7.38],1.52,ivory,'taper')
      }
      link(b,[0,.16,-4.47],[0,2.52,-5.94],1.24,ivory,'taper')
    })
  },
}
