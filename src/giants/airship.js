import { hull, joint, link } from './shape.js'
const ribs=[[-24,.54],[-22,4.01],[-18,6.92],[-11,8.96],[-3,9.48],[6,9.2],[14,7.45],[21,4.14],[25,1.01]]
export const hoop=hull([[-.5,1.008,1.008,-1.008],[.5,1.008,1.008,-1.008]],12)
export const envelope=hull(ribs.map(([z,w])=>[z,w,w,-w]),12)
const maroon=0x963e2a, linen=0xf7cb80,bronze=0x644130
export const airship={
  type:'airship',radius:27,center:17,lift:.95,
  pose(o,t,a) {
    return {heave:1.43*Math.sin(t*.74),travel:6*Math.sin(t*.31),pitch:.84*a.lift,roll:a.turn+.42*a.swing,yaw:.74*a.swing}
  },
  draw(b,o,t,a) {
    b.put('envelope',0,0,0,1,1,1,linen)
    for(const [z,r] of ribs.slice(2,-2))
      b.put('hoop',0,0,z,r,r,.45,bronze)
    for(const s of [-1,1]) {
      b.put('box',0,s*6.02,19,.71,9.82,6,maroon,0,s*.36)
      b.put('box',s*6.02,0,19,9.82,.71,6,maroon,-s*.36)
      for(const z of [-6,3]) link(b,[s*4,-7,z],[s*1.5,-12,z],.17,bronze)
      b.put('box',s*2.12,-12.62,3.4,2.3,.64,2,maroon)
      joint(b,s*3.34,-12.62,4.82,0,0,a.reduced?0:t*12,()=>{
        b.put('box',0,0,0,.37,4.31,.28,bronze)
        b.put('stone',0,0,0,.88,.88,.98,linen)
      })
    }
    joint(b,0,-11.86,-1,0,.065*Math.cos(t),a.swing*.29,()=>{
      b.put('haunch',0,-.77,0,4.87,3.37,14,bronze)
      b.put('box',0,0,0,4.23,1.59,11.6,maroon)
      for(let i=-3;i<=3;i++) b.put('box',0,0,i*1.49,4.3,.95,1.08,0x283e49)
      b.put('box',0,.92,0,4.51,.32,12.11,bronze)
    })
  },
}
