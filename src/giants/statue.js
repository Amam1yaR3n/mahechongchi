import { link } from './shape.js'

const stone=0xb1a690,shade=0x716f63,lichen=0x627260,carve=0x514f4a
export const statue={
  type:'statue',topples:true,center:13,radius:16,mass:1.8,lift:.6,
  pose(o,t,a) {
    const u=o.fallen?1:a.u*a.u*(3-2*a.u)
    return {pitch:-1.57*u,heave:-8.1*u,roll:.22*a.swing}
  },
  draw(b) {
    // A weathered robed guardian holding a tablet between wide sleeves.
    b.put('rock',0,-12.11,0,12.54,1.97,9.3,shade)
    b.put('rock',0,-10.9,0,11.46,.83,8.99,lichen)
    b.put('rock',0,-5.8,0,10.14,10.91,6.44,stone)
    b.put('rock',0,.32,0,10.92,7.91,6.5,stone,0,Math.PI)
    b.put('rock',0,-2.67,0,9.91,1.22,6.28,shade)
    for(const s of [-1,1]) {
      link(b,[s*3.54,3.7,-1.8],[-s*1.12,-2.6,-2.81],1.18,shade,'box',.64)
      link(b,[s*5,2.52,0],[s*5.67,-2.53,-1.41],4.4,shade)
      link(b,[s*5.71,-1.94,-1.28],[s*1.33,.04,-4.16],4.18,stone)
      b.put('stone',s*1.21,.18,-4.83,2.33,1.61,1.84,stone)
      b.put('box',s*2,-7,-2.62,.64,7.23,1,shade,0,.13,s*.14)
    }
    b.put('box',0,1.16,-4.72,1.97,5.73,.46,lichen,0,.17)
    b.put('haunch',0,7,0,7.41,8.35,6.67,stone)
    b.put('rock',0,10.65,0,7.75,2.74,7.4,shade)
    b.put('flue',0,12.92,0,4.69,2.51,4.67,lichen)
    b.put('box',0,7,-3.44,1.12,2.89,1.32,stone,0,-.22)
    b.put('box',0,5.03,-3.28,2.41,.26,.38,carve)
    for(const s of [-1,1]) {
      b.put('box',s*1.6,7.36,-3.32,1.71,.29,.55,carve,s*-.29,0,s*.04)
      b.put('box',s*1.51,8.13,-3.44,2.48,.58,.85,shade,s*-.29,0,s*.15)
      b.put('stone',s*3.29,6.36,0,1.6,3.99,1.49,stone)
    }
  },
}
