import { directSpeed, speedKmh } from './impact-speed.js'
import { clamp, hash, random, sweep } from './rules.js'

const IRON = 0x393b48, RUST = 0x804035, STEEL = 0x787c87, BRICK = 0xbd5d38
const QUARTER = Math.PI/2

// Use the same brick piers and open roof trusses on the stripped mill
// and in the debris. Long spans stay intact until their supports fail.
function frame(o, put) {
  const {x,z,w,h,d,color} = o, y = o.y || 0
  for (let j=-1; j<=1; j++) {
    const Z = z+j*d*.43
    put('truss',x,y+h-1,Z,w,1.85,.32,IRON)
    for (const side of [-1,1]) {
      const X = x+side*w*.44
      put('box',X,y+h*.47,Z,.54,h*.94,.54,IRON)
      const height = h*(.16+.32*hash(X*31,Z*17))
      put('box',X,y+height*.5,Z,1.62,height,1.64,color)
    }
  }
  for (const side of [-1,1])
    put('truss',x+side*w*.44,y+h-1,z,d*.88,1.65,.32,RUST,QUARTER)
  if (o.landmark) put('box',x+3,y+h*.5,z,3.8,h,3.8,color)
}

export function drawFactory(b,o,far) {
  const {x,z,w,h,d,color} = o, y = o.y || 0
  if (o.damage===1 && o.bay) {
    const {height,walls,alongZ}=o.bay
    for (const a of walls) {
      b.put('box',a.x,y+height/2,a.z,a.w,height,a.d,color)
      b.put('box',a.x,y+.92,a.z,a.w+.14,1.84,a.d+.14,0x50434a)
      if (far) continue
      // Stagger the exposed courses on both sides of the breach.
      const side=Math.sign(alongZ ? x-a.x : z-a.z)
      for(let row=0;row<9;row++) for(const end of [-1,1]) {
        const spread=.15+.36*hash(row,side,end)
        const X=a.x+(alongZ ? side*a.w/2 : end*(a.w/2-.22))
        const Z=a.z+(alongZ ? end*(a.d/2-.22) : side*a.d/2)
        b.put('box',X,y+.26+row*.51,Z,alongZ ? spread:.57,.47,alongZ ? .57:spread,row%3?BRICK:RUST)
      }
    }
    b.put('box',x,y+height+.14,z,w+.18,.28,d+.18,IRON)
    b.put('shattered',x,y+(h+height)/2,z,w,h-height,d,color)
    for (const a of o.parts) if (a[2]>=y+h) b.put(...a)
  } else if (o.damage===1) {
    for (const a of o.parts) {
      if (a[0]==='tower') b.put('shattered',...a.slice(1))
      else b.put(...a)
    }
  } else if (o.damage===2) {
    frame(o,(...a)=>b.put(...a))
    for (const a of o.parts) {
      if (a[0]==='stack' || a[0]==='smoke' || (a[0]==='rock' && a[2]>y+h)) b.put(...a)
    }
  } else {
    b.put('ground',x,y+.07,z,w,.06,d,0x504342)
    if (far) return
    const r = random(x*31,z*17)
    for (let i=0; i<10; i++) {
      const X=x+(r()-.5)*w*.91, Z=z+(r()-.5)*d*.91
      const size = .46+1.45*r()
      b.put(i%3 ? 'box' : 'masonry',X,y+size*.27,Z,size*1.52,size*.62,size*.72,i%3 ? color : BRICK,r()*3,.23*r(),.32*r())
    }
    b.put('truss',x,y+.58,z,w*.67,1.1,.43,IRON,r()-.5,.93)
    b.put('sheet',x-w*.24,y+.31,z+d*.24,3.8,1.3,2.6,STEEL,r()*3)
  }
}

// A low first strike opens a passage. The remaining masonry and, after
// the facade peels off, the actual steel posts still carry the roof.
export function factoryHit(o,p,dx,dz,pad=.3) {
  const y=p.y-(o.y||0)
  if (o.damage!==2 && (!o.bay || y+1.65>o.bay.height))
    return sweep(p.x,p.z,dx,dz,o,pad)
  let first=null
  function check(a) {
    const hit=sweep(p.x,p.z,dx,dz,a,pad)
    if (hit && (!first || hit.t<first.t)) first=hit
  }
  if (o.damage===1) {
    for (const a of o.bay.walls) check(a)
  } else {
    frame(o,(type,x,Y,z,w,h,d,color,yaw)=>{
      if (y+1.65<Y-h/2-(o.y||0) || y>Y+h/2-(o.y||0)) return
      check(yaw ? {x,z,w:d,d:w} : {x,z,w,d})
    })
  }
  return first
}

export function openBay(world,o,p,dx,dz,hit,ds,reduced) {
  const floor=o.y||0, height=Math.min(4.6,o.h*.55)
  if (o.bay || o.damage>=2 || p.y+1.65>floor+height) return false
  const x=p.x+dx*ds*hit.t,z=p.z+dz*ds*hit.t
  const alongZ=hit.axis==='z', center=alongZ?o.x:o.z, span=alongZ?o.w:o.d
  const offset=(alongZ?x:z)-center
  // Striking a corner pier directly takes the frame with it.
  if (Math.abs(offset)>span*.44-1.1) return false
  const walls=[]
  for (const side of [-1,1]) {
    const width=span*.5-2.4-side*offset
    if (width<=0) continue
    const at=center+side*(span-width)*.5
    walls.push(alongZ ? {x:at,z:o.z,w:width,d:o.d} : {x:o.x,z:at,w:o.w,d:width})
  }
  o.bay={height,walls,alongZ}
  const wave=world.pressure, r=random(o.x,o.z)
  breakFactory(wave,o,1,-dz,dx,dx,dz,p.v,reduced,{x,y:p.y+1,z})
  for (let i=0;i<(reduced?5:22);i++) {
    const k=(i%2?1:-1)*(6+11*r())*(reduced?.45:1), size=.32+.55*r()
    wave.chip(x-dz*k*.1,floor+r()*height,z+dx*k*.1,dx*13-dz*k,3+r()*8,dz*13+dx*k,
      size*1.6,size*.64,size,BRICK,r,floor,'box')
  }
  world.dirty=true
  return true
}

// The stack tapers from .62 to .42 of its width. A hit above the roof
// takes only the shaft, cap and smoke. The workshop can still collapse.
export function strikeStack(world,o,p,dx,dz,ds,reduced,kmh=speedKmh(p)) {
  if (o.hit || !o.landmark || o.tile.age!==1 || Math.abs(p.x-o.x)>8 || Math.abs(p.z-o.z)>5) return false
  const stack=o.parts.find(a=>a[0]==='stack')
  if (!stack) return false
  const [,x,y,z,w,h]=stack
  const height=p.y-y+h*.5
  if (height<-.02 || height>h+.55) return false
  const radius=height>=h-.55 ? 1.93 : w*(.62-.2*height/h)
  const u=p.x-x,v=p.z-z,along=u*dx+v*dz,side=v*dx-u*dz
  const span=(radius+.3)**2-side*side
  if (span<0 || Math.abs(along+clamp(-along,0,ds))>Math.sqrt(span)) return false
  const travel=Math.max(0,-along-Math.sqrt(span))
  if (kmh < directSpeed.stack) return travel > 0 ? 'blocked' : false
  const wave=world.pressure, sign=Math.sign(side)||1
  topple(wave,o,stack,-dz*sign,dx*sign,dx,dz,p.v,reduced)
  o.parts=o.parts.filter(a=>a!==stack && a[0]!=='smoke' && !(a[0]==='rock' && a[2]>y))
  const r=random(x*73,z*29)
  for(let i=0;i<(reduced?5:19);i++) {
    const kick=(r()-.5)*(reduced?13:32),size=.24+r()*.51
    wave.chip(p.x+dx*travel,p.y+r(),p.z+dz*travel,dx*12-dz*kick,r()*11,dz*12+dx*kick,
      size,size*.47,size*.73,i%4?BRICK:0xf0ceab,r,o.y||0)
  }
  world.dirty=true
  return true
}

// Release the chimney at its base. The courses tilt together, then open
// at the mortar joints, retaining the velocity of their point on the shaft.
function topple(wave,o,stack,nx,nz,dx,dz,speed,reduced) {
  const body = wave.bodies[wave.bodyIndex++ % wave.bodies.length]
  const r = random(o.x*71,o.z*29)
  // Most shafts pitch down the street in the direction of the wave.
  const lean = r()<.72 ? -.3-.26*r() : .24+.31*r()
  const yaw = Math.atan2(dx+nx*lean,dz+nz*lean)
  Object.assign(body,{o,stack,smoke:o.parts.filter(a=>a[0]==='smoke'),yaw,age:0,life:1.6,rate:(1.04+.34*r()+.34*clamp(speed/110))*(reduced ? .62 : 1),
    vx:dx*Math.min(20,speed*.17),vz:dz*Math.min(20,speed*.17)})
}

export function drawChimney(b,body) {
  const {stack,o,age:t,rate,yaw,vx,vz} = body
  const [,X,Y,Z,w,h,,color] = stack
  const base=Y-h*.5, floor=o.y || 0
  const split = .4/rate, a = Math.min(t,split)*rate
  const tilt = a*(.83+3.3*a), time = Math.max(0,t-split)
  const spin = rate*(.83+6.6*a)
  const ux = Math.sin(yaw), uz = Math.cos(yaw)
  const fall = 23*t*t
  // The chimney narrows towards its soot-black cap. The cream courses
  // remain attached to the two upper sections as the shaft comes apart.
  for (let i=0; i<4; i++) {
    const u = (i+.5)/4, radius = w*(1.24-.4*u)
    const along = h*u*(Math.sin(tilt)+time*spin*Math.cos(tilt))
    const high = h*u*(Math.cos(tilt)-time*spin*Math.sin(tilt))
    const fracture = hash(X*11,Z*19,i)-.5
    const angle = tilt+time*spin*(.72+u*.55+fracture)
    const drift = time*fracture*14
    const x = X+vx*t+ux*along+uz*drift, z = Z+vz*t+uz*along-ux*drift, y = base+high-fall
    if (y<floor-h*.13) continue
    const part = (offset,width,height,c) => {
      const drift = Math.sin(angle)*offset
      b.put('flue',x+ux*drift,y+Math.cos(angle)*offset,z+uz*drift,width,height,width,c,yaw,angle)
    }
    part(0,radius,h*.25,color)
    if (i>=2) part(h*.083,radius*1.01,h*.052,0xf0ceab)
    if (i===3) part(h*.125,w*1.1,1.1,0x43333a)
  }
  for (const a of body.smoke) {
    const s = a[4]*clamp(1-t*(1.6-.14*a[8]))
    if (s>0) b.put('smoke',a[1]+4*t,a[2]+6*t,a[3],s,s,s,a[7],a[8])
  }
}

export function breakFactory(wave,o,stage,nx,nz,dx,dz,speed,reduced,hit,lateral=0) {
  const previous = o.damage || 0
  if (stage<=previous) return
  const {x,z,w,h,d,color} = o, y = o.y || 0
  const r = random(x*89+stage,z*137)
  const force = (.78+.54*clamp(speed/110))*(hit ? 1.22 : 1)*(reduced ? .5 : 1)
  const stack = o.parts?.find(a=>a[0]==='stack')
  // Work from the street face, or the actual point of a direct strike.
  const faceX = hit ? Math.abs(dx)>.7 : Math.abs(nx)>.7
  const X = hit ? hit.x : x-(faceX ? Math.sign(nx)*w*.5 : 0)
  const Z = hit ? hit.z : z-(faceX ? 0 : Math.sign(nz)*d*.5)
  const side = Math.sign(dx*nz-dz*nx) || 1
  function eject(type,px,py,pz,W,H,D,c,yaw=0) {
    const heavy = type==='truss' || H>2
    const offset = (px-x)*nx+(pz-z)*nz
    const split = hit && (px-hit.x)*nx+(pz-hit.z)*nz<0 ? -1 : 1
    // Some pieces peel towards the road, keeping the middle clear.
    const clearance = lateral+offset-3-.5*Math.max(W,H,D)
    const kick = !hit && offset<-1 && r()<.66
      ? -Math.min(Math.max(0,clearance)/(heavy || type==='sheet' ? 1.28 : .87),(8+15*r())*force)
      : split*(heavy ? 3+10*r() : 6+16*r())*force
    const drift = Math.min(speed*(hit ? .56 : .26),34)+r()*14-7
    const up = (heavy ? 4-12*r() : type==='sheet' ? 2+11*r() : r()*19-7)*force
    const small = type==='sash' || W<1.4 && H<1
    const piece = wave.chip(px,py,pz,nx*kick+dx*drift,up,nz*kick+dz*drift,W,H,D,c,r,y,type,!small)
    piece.gravity = type==='sheet' ? 28 : 43
    piece.yaw = yaw
    piece.turn = (r()-.5)*(heavy ? 6 : small ? 24 : 13)*force
  }
  if (!previous) {
    for (let j=0; j<(reduced ? 4 : 21); j++) {
      const offset = (r()-.5)*(hit ? 4 : (faceX ? d : w)*.95)
      const px = X+(hit ? -dz : faceX ? 0 : 1)*offset
      const pz = Z+(hit ? dx : faceX ? 1 : 0)*offset
      const py = hit ? hit.y+r()*4 : y+1.4+r()*(h-2)
      if (j%7===0) eject('sash',px,py,pz,1.12,1.85,.11,IRON,faceX ? QUARTER : 0)
      else {
        const kick = (hit ? Math.sign(offset) : -1)*(4+17*r())*force
        const carry = Math.min(31,speed*.28)*r()
        wave.fragment(px,py,pz,nx*kick+dx*carry,r()*14-5,nz*kick+dz*carry,.22+.61*r(),'glass',color,j,r,y)
      }
    }
  }
  if (!hit && !reduced) wave.impacts.sparks.burst(X,y+Math.min(h*.7,6),Z,dx,dz,speed*.3,
    .84,stage>1,stage===1,side)
  if (previous<2 && stage>=2) {
    // The sawtooth roof separates into strips along its three bays.
    for (let j=-1; j<=1; j++) for (const s of [-1,1]) {
      if (reduced ? s<0 : j!==0 && r()<.23) continue
      eject('sheet',x+j*w*.31,y+h+.36,z+s*d*.24,w*(.16+.14*r()),1.4+r(),d*(.23+.19*r()),j ? STEEL : 0x514d58)
    }
    for (let j=0; j<(reduced ? 5 : 24); j++) {
      const span = (r()-.5)*(hit ? 4 : faceX ? d : w)
      const size = .62+.7*r(), group = j%4===0
      eject(group ? 'masonry' : 'box',X+(hit ? -dz : faceX ? 0 : 1)*span,y+1+r()*(h-1),Z+(hit ? dx : faceX ? 1 : 0)*span,
        size*(group ? 3.1 : 1),size*(group ? 1.24 : .37),size*.51,j%3 ? color : BRICK,faceX ? QUARTER : 0)
    }
  }
  if (stage===3) {
    frame(o,eject)
    if (stack) topple(wave,o,stack,nx,nz,dx,dz,speed,reduced)
    for (let j=0; j<(reduced ? 6 : hit ? 48 : 22); j++) {
      const span=(r()-.5)*(hit ? 5 : w)
      const size = .26+r()**2*.93
      eject('box',X-dz*span,hit ? hit.y+r()*3 : y+1+r()*h*.52,Z+dx*span,
        size,size*.36,size*.53,j%2 ? BRICK : color)
    }
    o.hit = true
    wave.record?.(o)
  }
  o.damage = stage
}
