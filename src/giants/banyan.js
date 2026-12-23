import { link, joint } from './shape.js'
import { Vector3 } from 'three'
import { random } from '../rules.js'

export const banyan={
  type:'banyan',topples:true,radius:19,center:10,mass:1.56,lift:1.28,
  pose(o,t,a) {
    const fall=o.fallen??a.side*a.u*a.u*(3-2*a.u)
    return {pitch:.1*a.lift,roll:fall*1.62+(a.flight?.36*a.swing:0),yaw:a.flight?.35*a.swing:0}
  },
  gust(wave,o,f,m,mach) {
    if(mach<3.3 || o.pruned) return
    o.pruned=true
    const rng=random(o.x,o.z)
    for(let i=0;i<(f.reduced?4:18);i++) {
      const v=new Vector3(Math.sin(i*2.4)*8,6+rng()*5,Math.cos(i*2.4)*8).applyMatrix4(m)
      const k=(f.reduced?.32:1)*(.55+rng())
      wave.fragment(v.x,v.y,v.z,k*f.dx,k*6,k*f.dz,i%3?.72:1.18,i%3?'leaf':'wood',
        i%3?0x71a441:0x694438,i,rng,o.y)
    }
  },
  draw(b,o,t,a) {
    const rng=random(o.tile.i,o.tile.j), bark=0x694438
    b.put('limb',0,-4,0,5.9,13,5.9,bark)
    const bend=a.flight?0:3*a.swing
    b.put('tree',bend,11.46,0,18,8.46,16,0x71a441)
    for(let i=0;i<10;i++) {
      const h=4+rng()*4, span=8+4*rng()
      joint(b,0,0,0,i*2.4,0,0,()=>{
        link(b,[0,-4,0],[0,h,span],2.31,bark)
        link(b,[0,-10,6+rng()*2],[0,-6,1.43],2.45,0x84503b)
        link(b,[0,-10.6,3.1],[.4,1.52,.6],1.75,0x84503b)
        const tip=[bend*Math.cos(i*2.4),h+1,span+bend*Math.sin(i*2.4)]
        b.put('tree',...tip,11.8,6+rng()*2,11.6,[0x377550,0x538e48,0x719d38][i%3],i,.16)
        if(!o.pruned || i%3) b.put('stone',tip[0],h+3.6,tip[2],9,4.12,9,0x8db83e)
        // Pale hanging roots lag behind the rotating crown.
        const sway=.45*Math.sin(t+i)+2*a.swing
        link(b,[0,h,span],[sway,h-5-8*rng(),span+.5],.28,0xa27242)
        if(i%2) link(b,[0,-10.4,span-2],[0,h,span-1],.95,bark)
        if(a.flight || o.fallen) {
          const reveal=o.fallen?1:Math.min(1,a.u*6)
          link(b,[0,-9.7,4],[sway,-10-3.6*reveal,6.1],1.37,bark,'taper')
          b.put('stone',0,-10,3,4,2.1,4,0x694637)
        }
      })
    }
  },
}
