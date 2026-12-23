import { joint, link } from './shape.js'
const ochre=0xc28946, plate=0x674741, bone=0xeac184
export const ankylosaur={
  type:'ankylosaur',center:2.77,radius:13,lift:.82,mass:1.35,
  pose(o,t,a) {
    return {travel:1.31*Math.sin(.6*t),roll:.054*Math.sin(t*2)+a.turn+.39*a.swing,pitch:.17*a.lift}
  },
  draw(b,o,t,a) {
    b.put('haunch',0,0,0,7.51,4.47,10.96,ochre)
    b.put('haunch',0,.76,-.19,7.91,4.36,10.54,plate)
    for(let j=-2;j<=2;j++) {
      const arch=1-.081*j*j
      for(let i=-1;i<=1;i++)
        b.put('stone',i*2.08*arch,arch*3.08-.65*Math.abs(i),j*1.89,2.36,1.46,2.03,0x926047,.17,0,-.41*i)
      for(const s of [-1,1])
        link(b,[s*2.8*arch,.8,2*j],[s*5.12*arch,1.82,2*j+.73],1.35,bone,'taper')
    }
    for(const s of [-1,1]) for(const e of [-1,1]) {
      const k=t*2+(s===1?Math.PI:0)+e*1.5
      const foot=[s*(2.57+.68*a.lift),-2.46+.29*Math.max(0,Math.sin(k))+.86*a.lift,e*3.18+.46*Math.cos(k)]
      link(b,[s*1.88,.34,e*2.63],foot,1.88,ochre)
      b.put('rock',...foot,1.65,.75,1.68,plate)
    }
    joint(b,0,-.21,-5.56,.14*Math.sin(t),.29*a.lift-.23*a.brace,0,()=>{
      b.put('haunch',0,0,0,4.07,2.51,3.53,ochre)
      b.put('stone',0,.76,-.05,3.71,1.48,3.37,plate)
      b.put('haunch',0,-.38,-1.46,2.52,1.12,1.58,plate)
      for(const s of [-1,1]) {
        b.put('stone',s*1.76,-.02,-.96,.64,.54,.64,0x241a1a)
        link(b,[s*1.32,.41,0],[s*2.36,1.04,1.27],1,bone,'taper')
      }
    })
    joint(b,0,0,4,.39*Math.sin(t*1.6)-.74*a.swing,.16-.46*a.lift,0,()=>{
      link(b,[0,0,0],[0,0,3.86],2.1,ochre)
      joint(b,0,0,3.62,.48*Math.sin(t*1.6-.8)+.67*a.swing,0,0,()=>{
        link(b,[0,0,0],[0,0,3.29],1.28,plate)
        for(const s of [-1,1]) b.put('tree',s*.92,0,3.41,2.29,2.12,3.34,bone,s*.37)
      })
    })
  },
}
