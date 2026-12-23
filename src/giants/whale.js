import { hull, joint } from './shape.js'

export const whaleShape={
  baleen:hull([[-16,1.1,.1,-.6],[-15,2.65,.8,-1.42],[-11,3.47,2.35,-2.6],
    [-6,3.96,3.43,-3.22],[0,3.68,3.27,-3.16],[6,2.42,2.27,-2.1],[10,1.32,1.3,-1.12]],12,-.18),
  peduncle:hull([[-.6,1.45,1.41,-1.22],[3,.79,.91,-.77],[5.5,.67,.46,-.32]],8,-.2),
  fluke:hull([[-1.9,.21,.12,-.1],[-1.35,2.48,.45,-.32],[0,2.22,.27,-.22],[1.84,.04,.03,-.03]],8),
}

export const whale={
  type:'whale', water:true, radius:19, center:.15, lift:1.06, mass:1.4,
  pose(o,t,a) {
    return { travel:4*Math.sin(t*.39), heave:-2.4*a.brace+.72*Math.sin(t*1.05)-.38,
      pitch:.065*Math.sin(t*1.3)+.57*a.lift,roll:a.turn+.18*a.swing }
  },
  draw(b,o,t,a) {
    const blue=0x336087, beat=Math.sin(t*2.12)
    b.put('baleen',0,0,0,1,1,1,blue)
    b.put('peak',0,2.14,6.4,.8,2.65,2.4,0x244569,0,.55)
    for(const s of [-1,1]) {
      b.put('stone',s*3.51,.14,-9.52,.36,.48,.62,0x101f36)
      b.put('haunch',s*2.73,-.55,-13,.18,.17,4.9,0x1e3b58,s*.32,.052)
      b.put('haunch',s*5.04,-1.55,-2.7,1.94,.76,8.12,0x295076,s*.85,.16, s*(.23*beat-.45*a.lift))
    }
    joint(b,0,0,9.68,0,.34*beat+.38*a.lift,0,()=>{
      b.put('peduncle',0,0,0,1,1,1,blue)
      joint(b,0,.08,5.25,0,.39*Math.sin(t*2.12-1),0,()=>{
        for(const s of [-1,1]) b.put('fluke',s*2.63,0,.9,.84,1,1.7,0x2c557c,s*.86,0,s*.13)
      })
    })
    // The plume is decoration, never a solid part of the animal.
    if(b.collision || a.flight || a.reduced) return
    const breath=t%5.4
    for(let i=0;i<22;i++) {
      const u=(breath-i*.032)/1.23
      if(u<0 || u>1) continue
      const r=.34+.58*u
      b.put('stone',Math.cos(i*2.4)*u*3,3.2+u*(23-19*u),-6+Math.sin(i*2.4)*u*3,
        r,2.1-1.5*u,r,0xdaf8ff,0,.2)
    }
  },
}
