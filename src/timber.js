import { clamp, random, sweep } from './rules.js'

const QUARTER = Math.PI/2
const RED = 0xac2e21, LINTEL = 0x7e2620, PINE = 0xe29e54, TILE = 0x493b48

// Use the actual taper of each storey instead of extending the footprint
// of the first floor to the height of the finial.
export function pagodaHit(o,p,dx,dz) {
  if (o.hit || !o.landmark || o.tile.age!==2 || Math.abs(p.x-o.x)>13 || Math.abs(p.z-o.z)>13) return null
  let first=null
  for (const [type,x,y,z,w,h,d] of o.parts) {
    if (Math.abs(p.y-y)>h*.5 || y<=(o.y||0)+o.h) continue
    if (type!=='box' && type!=='peak' && type!=='stone') continue
    const scale=type==='peak' ? 1.26-1.02*((p.y-y)/h+.5) : 1
    const hit=sweep(p.x,p.z,dx,dz,{x,z,w:w*scale,d:d*scale})
    if (hit && (!first || hit.t<first.t)) first=hit
  }
  return first
}

// Only direct contact tears a complete gap in the eave. A passing
// gust exposes the boards under individual tiles on an intact slope.
function panel(roof, side, put) {
  const [,x,y,z,w,h,d,color] = roof
  const yaw = side*QUARTER
  put('roofPanel',x+Math.sin(yaw)*w*.32,y,z+Math.cos(yaw)*d*.32,w,h,d,color,yaw)
}

function frame(o,put) {
  const {x,z,w,d,h} = o, y = o.y || 0
  for (const s of [-1,1]) {
    for (const t of [-1,0,1])
      put('box',x+s*w*.43,y+h*.48,z+t*d*.43,.64,h*.96,.64,RED)
    put('box',x,y+h*.48,z+s*d*.43,.64,h*.96,.64,RED)
    put('box',x+s*w*.43,y+h-.64,z,.78,.84,d,LINTEL)
    put('box',x,y+h-.64,z+s*d*.43,w,.84,.78,LINTEL)
  }
}

export function drawTimber(b,o,far) {
  const {x,z,w,h,d,damage} = o, y = o.y || 0
  if (damage===3) {
    // Leave the broken feet of the posts and a scatter of tile and wood.
    const r = random(x*31,z*13)
    b.put('ground',x,y+.06,z,w,.05,d,0x866045)
    if (far) return
    for (let i=0; i<4; i++) {
      const X=x+(i%2 ? 1 : -1)*w*.43, Z=z+(i<2 ? 1 : -1)*d*.43
      const height=.34+r()*1.13
      b.put('box',X,y+height*.5,Z,.65,height,.65,RED)
      b.put('box',X,y+height,Z,.56,.16,.56,PINE,0,r()*.4)
      b.put('box',x+(r()-.5)*w*.74,y+.22,z+(r()-.5)*d*.74,2+r()*4,.39,.5,LINTEL,r()*3,0,r()*.15)
    }
    for (let i=0; i<12; i++)
      b.put('pantile',x+(r()-.5)*w,y+.16,z+(r()-.5)*d,.73,.32,.93,i%3 ? TILE : 0x315366,r()*6,r()*.55)
    return
  }
  const first = o.parts.find(a => a[0]==='eave')
  for (const a of o.parts) {
    if (a===first && !o.brokenEaves && o.looseSide != null) {
      b.put('wornRoof', ...a.slice(1), o.looseSide*QUARTER)
    } else if (a===first) {
      for (let side=0; side<4; side++) {
        if (o.brokenEaves & (1<<side)) continue
        if (side===o.looseSide) b.put('wornPanel', ...a.slice(1), side*QUARTER)
        else panel(a,side,(...part) => b.put(...part))
      }
    } else if (damage===1 || a[2]>y+h || a[0]==='rock') b.put(...a)
  }
  if (damage===2) frame(o,(...part) => b.put(...part))
}

// Pressure peels the street-facing slope. A collision instead splits
// everything about the line through the actual point of impact.
export function breakTimber(wave,o,stage,nx,nz,dx,dz,speed,reduced,hit,lateral=0) {
  const previous = o.damage || 0
  // Each slope can break independently, even after a gust stripped the walls.
  const cut = stage===1 && hit?.side!=null
  if (cut ? previous===3 || (o.brokenEaves & (1<<hit.side)) : previous>=stage) return
  const {x,z,w,h,d} = o, floor = o.y || 0
  const r = random(x*41+stage,z*53)
  const force = (.88+.62*clamp(speed/115))*(hit ? 1.25 : 1)*(reduced ? .53 : 1)
  const roofs = o.parts?.filter(a => a[0]==='eave') || []
  const first = roofs[0] || ['eave',x,floor+h+1.12,z,w+3,2.3,d+3,TILE]
  const side = (X,Z) => hit ? Math.sign((X-hit.x)*nx+(Z-hit.z)*nz) || (r()<.5 ? -1 : 1) : 1
  // Some of the near face rolls back into the street. Limit that
  // movement by actual clearance, including on oblique passes.
  function scatter(X,Z,kick,padding) {
    if (hit) return side(X,Z)*kick
    const edge = (X-x)*nx+(Z-z)*nz
    if (edge>=-1 || r()>.67) return kick
    return -Math.min(kick,Math.max(0,lateral+edge-padding)/.7)
  }
  function launch(type,X,Y,Z,W,H,D,color,yaw=0) {
    const kick = scatter(X,Z,(12+19*r())*force,6)
    const drift = (hit ? Math.min(speed*.62,48) : Math.min(speed*.28,34))+r()*20-8
    const up = (kick<0 && !hit ? 1+8*r() : 3+15*r())*force
    const c = wave.chip(X,Y,Z,nx*kick+dx*drift,up,nz*kick+dz*drift,W,H,D,color,r,floor,type,true)
    c.yaw = yaw
    c.turn = (r()<.5 ? -1 : 1)*(3+6*r())*force
    c.gravity = 39
  }
  // Two courses of clay follow the four straight sections of the
  // curved rim in makeEave. Keep the grid in sync with WORNROOF.
  function tiles(roof,face,peel) {
    const yaw=face*QUARTER, u=Math.sin(yaw), v=Math.cos(yaw)
    const span=roof[4], along=dx*v-dz*u
    const seed=Math.abs(Math.round(roof[1]+roof[3]))%13
    const stride=peel ? 1 : roof===first ? 4 : 8
    let count=0
    for (let col=0; col<32; col+=stride) {
      const a=(col-15.5)*.03, edge=Math.abs(a)
      const rim=.5+.00375*Math.min(1,edge/.2575)+.05625*Math.max(0,(edge-.2575)/.3025)
      const group=Math.floor((col+seed)/3)
      const loss=(group*group*7+group*13+seed*3+col*5)%31
      for (let row=0; row<(peel ? 2 : 1); row++) {
        if (peel && loss >= (row ? 9 : 18)) continue
        if (reduced && count++%4) continue
        const inset=(row+.5)*.038, b=rim-inset
        const X=roof[1]+span*(u*b+v*a), Z=roof[3]+span*(v*b-u*a)
        const Y=roof[2]+roof[5]*(-.5+(rim-.5)*5.33+inset*3)+.08
        const kick=peel ? -Math.min(3+9*r(),Math.max(0,lateral+((X-x)*nx+(Z-z)*nz)-2))*force
          : scatter(X,Z,(7+16*r())*force,3.6)
        const drift=peel ? (4+9*r())*force : Math.min(speed*.34,38)+20*r()-10
        const up=(peel ? 6+9*r() : 3+14*r())*force
        const size=Math.min(.61,span*.03)*(.91+.12*r())
        const c=wave.chip(X,Y,Z,nx*kick+dx*drift,up,nz*kick+dz*drift,
          size,size*.37,size*1.32,r()<.24 ? 0x526878 : roof[7],r,floor,'pantile')
        c.yaw=yaw
        c.pitch=Math.atan(3*roof[5]/span)
        c.spin=0
        c.turn=(r()<.5 ? -1 : 1)*(5+12*r())*force
        c.life=1.25+.34*r()
        // The near corner lifts first. A paused game freezes the tiles
        // in place, and skipped frames consume only the remaining delay.
        if (peel) {
          c.delay=(.5+along*a)*.16+row*.032+r()*.035
          // Do not retain an entire streamed tile through the chip pool.
          c.support = o.tileSupport ??= { attached:true }
        }
      }
    }
  }
  function rafters(roof,face) {
    const yaw=face*QUARTER, u=Math.sin(yaw), v=Math.cos(yaw)
    for (const t of reduced ? [0] : [-.23,.23]) {
      const span=roof[4]
      launch('box',roof[1]+span*(u*.37+v*t),roof[2],roof[3]+span*(v*.37-u*t),
        span*(.13+.09*r()),.19,.28,t<0 ? LINTEL : PINE,yaw)
    }
  }
  if (cut) {
    o.brokenEaves |= 1<<hit.side
    if (o.looseSide===hit.side) {
      o.looseSide=null
      if (o.tileSupport) o.tileSupport.attached=false
    } else tiles(first,hit.side,false)
    rafters(first,hit.side)
    o.damage=Math.max(1,previous)
    return
  }
  if (!previous) {
    const ax = hit ? -dx : -nx, az = hit ? -dz : -nz
    const face = hit?.side ?? (Math.abs(ax)>Math.abs(az) ? (ax>0 ? 1 : 3) : (az>0 ? 0 : 2))
    o.looseSide=face
    tiles(first,face,!hit && stage<3)
  }
  if (previous<2 && stage>=2) {
    // Doors, screens and plaster shear off ahead of the heavier posts.
    const count = reduced ? 4 : 16
    for (let i=0; i<count; i++) {
      const a = r()-.5, b = i%2 ? .49 : -.49
      const X=x+w*(i%4<2 ? a : b), Z=z+d*(i%4<2 ? b : a)
      launch('box',X,floor+h*(.23+.51*r()),Z,.6+r()*1.45,h*(.18+.35*r()),.2,
        i%3 ? 0x692e24 : 0xd8a171,i%4<2 ? 0 : QUARTER)
    }
  }
  if (stage===3) {
    if (o.tileSupport) o.tileSupport.attached=false
    frame(o,launch)
    for (const roof of roofs) {
      for (let i=0; i<4; i++) {
        if (roof===first && (o.brokenEaves & (1<<i))) continue
        if (roof===first ? i!==o.looseSide : i===(o.looseSide ?? 0)) tiles(roof,i,false)
        if (!reduced || roof===first || i%2===0) rafters(roof,i)
      }
      if (roof!==first) {
        const span = roof[4]*.66
        launch('box',x,roof[2]-2.77,z,span,2.95,span,RED)
        launch('box',x,roof[2]-2.37,z,span*1.03,.65,span*1.03,PINE)
      }
    }
    for (const a of o.parts || []) if (a[0]==='peak' || a[0]==='stone') launch(...a)
    o.hit = true
    wave.record?.(o)
  }
  // Splinters stay close to the torn joint. At a direct hit centre
  // them on the swept face rather than the middle of the building.
  if (stage>=2) for (let i=0; i<(reduced ? 5 : hit ? 42 : 20); i++) {
    const s = r()-.5
    const X = hit ? hit.x-dz*s*3 : x-nx*w*.45+dx*s*w
    const Z = hit ? hit.z+dx*s*3 : z-nz*d*.45+dz*s*d
    const kick = side(X,Z)*(6+24*r())*force, drift = Math.min(speed*.75,48)*r()
    wave.fragment(X,hit ? hit.y+r()*2 : floor+r()*h,Z,nx*kick+dx*drift,
      (r()*21-4)*force,nz*kick+dz*drift,.14+.43*r(),'wood',PINE,i,r,floor)
  }
  o.damage = stage
}
