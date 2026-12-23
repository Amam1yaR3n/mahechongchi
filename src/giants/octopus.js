import { joint, link } from './shape.js'

export const octopus={
  type:'octopus',water:true,radius:15,center:1.4,lift:1.12,
  pose(o,t,a) {
    return {heave:-2.2*a.brace+.65*Math.sin(t*1.37),pitch:-.14+.36*a.lift,roll:a.turn+.27*a.swing,yaw:.42*Math.sin(.55*t)}
  },
  draw(b,o,t,a) {
    const red=0xbe473e, dark=0x943042, gold=0xffb84d
    const pulse=Math.sin(t*2.74)
    b.put('haunch',0,3.52,1.22,7.14-.28*pulse,8.78+.38*pulse,7.75,red,0,.55)
    b.put('tree',0,.51,-.38,7.04,5.8,6.6,0xe06447)
    for(const s of [-1,1]) {
      b.put('haunch',s*2.42,1.7,-2.12,2.4,2.1,1.8,dark,s*-.61)
      b.put('stone',s*2.62,1.72,-2.72,1.82,1.37,1.04,gold,s*-.61)
      b.put('box',s*2.88,1.72,-3.09,1.01,.31,.24,0x261f35,s*-.61)
    }
    // Each arm has a travelling bend. Lift reaches the tips last.
    for(let i=0;i<8;i++) joint(b,0,0,0,(i+.5)*Math.PI/4,0,0,()=>{
      let p=[0,0,1.82]
      for(let j=0;j<8;j++) {
        const wave=t*2.6+i*2.36-j*.66
        const drag=Math.max(0,Math.sin(Math.PI*(a.u-.045*j)))*a.lift
        const bend=.28*Math.sin(wave)-.24+Math.max(0,j-3)**2*.14*(1+.35*Math.cos(i*3))-
          drag*(.8+.85*Math.cos(i*1.8))
        const span=1.68-.066*j, r=span*Math.cos(bend)
        const q=[p[0]+.65*Math.sin(wave*.9),p[1]+span*Math.sin(bend),p[2]+r]
        const w=2.32-j*.26
        link(b,p,q,w,i%2?red:0xd85540,j===7?'taper':'limb')
        if(j<7) b.put('stone',...q,.86*w,.86*w,.86*w,i%2?red:0xd85540)
        if(j<6) b.put('stone',q[0],q[1]-.37*w,q[2],.53*w,.38*w,.53*w,0xffab7c)
        p=q
      }
    })
  },
}
