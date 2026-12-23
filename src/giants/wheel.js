import { shoreDistance } from '../terrain.js'
import { clamp } from '../rules.js'
import { link, joint, frame } from './shape.js'
const cream=0xffedbe, blue=0x345972, red=0xdb462e
export const wheel={
  type:'wheel',radius:23,center:21,lift:.73,mass:1.3,
  pose(o,t,a) {
    return {pitch:a.flight?.22*a.swing:0,roll:a.flight?.08*a.swing:0,heave:-1.46*(o.loose?1:a.u*a.u)}
  },
  draw(b,o,t,a) {
    const f=a.flight, turn=(o.rotation??t*.14)+a.turn
    const root=b.transform
    if(!o.loose) {
      if(f) b.transform=frame(f.x,f.y-21,f.z,o.yaw)
      else b.transform=frame(o.x,o.y,o.z,o.yaw)
      const drop=f?Math.min(1,a.u*3):0
      for(const s of [-1,1]) for(const d of [-1,1])
        link(b,[s*8,-.3,d*4],[s*8*drop,21*(1-drop),d*(2.8+15*drop)],1.4,blue,'box')
      b.transform=root
    }
    b.put('flue',0,0,0,5,7,5,red,0,Math.PI/2)
    b.put('flue',0,0,0,3,7.4,3,cream,0,Math.PI/2)
    for(let i=0;i<16;i++) {
      const k=turn+i*Math.PI/8, x=17*Math.cos(k),y=17*Math.sin(k)
      for(const s of [-1,1]) {
        const p=[x,y,s*1.9]
        link(b,[0,0,s*1.9],p,.24,cream,'box')
        link(b,p,[17*Math.cos(k+.393),17*Math.sin(k+.393),p[2]],.64,red,'box')
      }
      // Independent bearings: cabins hang vertically while the wheel turns.
      joint(b,x,y,0,0,0,a.flight?.58*a.swing*Math.sin(3*k+t*6):a.swing*(.8+.2*Math.sin(k)),()=>{
        const paint=[0xef6842,0x13a4ac,0xf3ac2a,0x457abf][i%4]
        b.put('box',0,0,0,2.83,.38,3.55,paint)
        b.put('box',0,-1.15,0,2.35,2.03,2.97,0x244963)
        b.put('box',0,-2,0,2.71,1.13,3.27,paint)
        b.put('box',0,-1,0,.16,1.72,3.04,cream)
      })
    }
  },
  land(o,f,world) {
    o.loose=true
    o.rotation??=(world.pressure.time+o.phase)*.14
    const along=f.dx*Math.cos(o.yaw)-f.dz*Math.sin(o.yaw)
    o.roll={start:world.pressure.time,distance:clamp(along*1.2,-26,26),last:0}
  },
  step(world,o,p,time) {
    if(!o.roll) return
    const roll=o.roll, u=clamp((time-roll.start)/1.55)
    const travel=roll.distance*u*(2-u)
    const ds=travel-roll.last
    const x=o.x+ds*Math.cos(o.yaw), z=o.z-ds*Math.sin(o.yaw)
    const tile=world.at(x,z)
    if(!tile || shoreDistance(tile.grid,x,z)>-6) {
      o.roll=null
      return
    }
    o.x=x
    o.z=z
    o.y=world.height(x,z)
    o.rotation-=ds/19.54
    roll.last=travel
    if(u===1) o.roll=null
  },
}
