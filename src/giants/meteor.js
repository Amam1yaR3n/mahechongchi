import { clamp, random } from '../rules.js'
import { joint } from './shape.js'

function embers(world,o,reduced) {
  const r=random(o.x,o.z)
  for(let j=0;j<(reduced?6:31);j++) {
    const k=6.28*r(),v=(5+23*r())*(reduced?.4:1)
    world.pressure.chip(o.x,o.y+1.4,o.z,Math.cos(k)*v,5+v,Math.sin(k)*v,
      .49,.56,.78,0xff871a,r,o.y,'cinder')
  }
}

export const meteor={
  type:'meteor',radius:10,center:5.15,lift:2.51,mass:1.46,
  step(world,o,p,time,reduced) {
    if(o.cold || o.flight) return
    if(o.drop===undefined) {
      if(p.starting) return
      const distance=Math.hypot(p.x-o.x,p.z-o.z)
      if(distance>Math.min(192,68+p.v*1.35)) return
      o.drop=time
      o.delay=clamp((distance-49)/Math.max(1,p.v),.41,1.68)
    }
    if(time>=o.drop+o.delay) {
      o.cold=true
      embers(world,o,reduced)
      return o.drop+o.delay
    }
  },
  pose(o,t,a) {
    const u=o.drop===undefined?0:clamp((t-o.phase-o.drop)/o.delay)
    const fall=o.cold || a.flight?0:1-u*u
    return {heave:59*fall,travel:-8*fall,pitch:0,roll:0}
  },
  draw(b,o,t,a) {
    const hot=!o.cold || a.flight
    joint(b,0,0,0,hot?t*.64:0,hot?t+a.turn:0,0,()=>{
      b.put('stone',0,0,0,10.27,10.71,10.44,hot?0xf56d20:0x573a35)
      for(let i=0;i<15;i++) {
        const k=i*2.4,y=(i-7)/7,r=Math.sqrt(1-y*y)*3.54
        b.put('stone',r*Math.sin(k),3.46*y,r*Math.cos(k),4.67,4.38,4.86,
          i%3?0x392938:0x794232,k,.52)
      }
    })
    if(b.collision || !hot) return
    const sense=a.flight && a.u*a.flight.duration<Math.sqrt(a.flight.height/20)?-1:1
    for(let i=0;i<(a.reduced?5:22);i++) {
      const u=(t*1.67+i*.382)%1,r=(1-u)*3.84+.21
      b.put(i%3?'cinder':'stone',Math.sin(i*2.4)*r,sense*(4+u*15),Math.cos(i*2.4)*r+u*4,
        r,r*2.19,r,i%3?0xfa9832:0x683530,0,.18*sense)
    }
  },
  land(o,f,world) { o.cold=true; embers(world,o,f.reduced) },
}
