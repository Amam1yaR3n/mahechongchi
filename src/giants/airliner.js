import { hull, link } from './shape.js'
export const airframe={
  fuselage:hull([[-21,.67,-.14,-1.04],[-19,2.22,1.1,-2.24],[-16,2.93,2.71,-2.82],
    [-13,3,3,-3],[10,3,3,-3],[16,1.84,2.73,-.7],[21,.31,2.16,1.48]],12,-.7),
  swept:hull([[-5.6,3,.32,-.44],[0,3,.3,-.42],[7,2,.18,-.2],[10,.6,.1,-.1]],6)
}
export const airliner={
  type:'airliner',radius:30,center:9.5,lift:1.33,mass:1.3,
  pose(o,t,a) {
    return {travel:15*Math.sin(.39*t),heave:2*Math.cos(t*.72),pitch:.07+.29*a.lift,roll:a.turn+.52*a.swing+.07*Math.cos(t*.81)}
  },
  draw(b,o,t,a) {
    const white=0xf5f1e6, coral=0xe6462a,glass=0x213554
    b.put('fuselage',0,0,0,1,1,1,white)
    b.put('box',0,5.33,16,.65,9,4.68,coral,0,.52)
    b.put('box',0,6.2,16.5,.71,.83,5,white,0,.52)
    for(const s of [-1,1]) {
      b.put('box',s*1.03,1.14,-18.15,2.19,.64,.6,glass,-s*.42,-.51)
      for(let i=0;i<14;i++)
        b.put('box',s*2.89,.62,-13+i*1.74,.19,.64,.71,glass)
      b.put('box',s*2.82,-.88,0,.19,.4,24,coral)
      // The leading edge sweeps back from the engine pylons.
      b.put('swept',s*10.65,.04,2.49,1.55,1.42,1.53,s>0?white:0xe0e4e5,s*1.06,0,.09*s)
      link(b,[s*23.7,0,9.85],[s*24.56,2.4,10.6],.38,coral,'box',1.7)
      b.put('box',s*5,2.17,16.3,12,.45,3.26,white,-s*.38,0,s*.09)
      b.put('box',s*8.2,-1.28,-.6,.68,2.88,3.37,0x95a6af)
      b.put('flue',s*8.2,-2.89,-1.23,3.64,5.8,3.64,coral,0,-Math.PI/2)
      b.put('flue',s*8.2,-2.89,-4.16,2.92,.24,2.92,glass,0,Math.PI/2)
      b.put('stone',s*8.2,-2.89,-4.32,.88,.88,1.15,white)
    }
  },
}
