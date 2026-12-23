import { Vector3, Float32BufferAttribute, Matrix4, CylinderGeometry } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { clamp, random } from './rules.js'
import { smooth } from './motion.js'
import { elevation, faultDistance, GRAVITY } from './terrain.js'
import { rockHit, rockDistance } from './rock-hull.js'

// Spatter has hardened on the two banks of an open fissure. The inner
// surfaces face the pool, the backs slope into the ground. Two low gaps
// connect the pool to the bare fault at either end.
const banks=[
  // side, along, inner radius, outer radius, half length, height, tilt
  [-1, 2.66,1.37,3.87,1.31,1.13,-.46],
  [-1, .38,1.83,5.26,1.94,2.67,-.13],
  [-1,-2.19,1.32,4.52,1.48,1.92, .54],
  [ 1, 2.29,1.45,4.08,1.48,1.64, .39],
  [ 1,-.22,1.99,4.89,1.63,2.19,-.37],
  [ 1,-2.54,1.29,3.99,1.28,3.42,-.51],
]
const blocks={}
export const fountainGeometry={}
for(const [index,[side,z,inner,outer,len,h,tilt]] of banks.entries()){
  const name='fountainBank'+index
  const at=(f,y,d)=>new Vector3(side*(inner+(outer-inner)*f),y,z+len*d)
  const points=[
    at(-.14,-.83,-.71),at(-.08,-.86,.8),at(.52,-.77,1.13),
    at(1,-.87,.54),at(1.07,-.79,-.47),at(.63,-.84,-1.09),
    at(.04,h*.59,-.73),at(-.04,h*.55,.59),at(.36,h*.46,1.01),
    at(.86,h*.24,.57),at(.91,h*.31,-.34),at(.51,h*.56,-.86),
    at(.24,h,tilt),at(.48,h*.84,tilt+.24),at(.08,h*.87,-.55*tilt),
  ]
  const centre=points.reduce((sum,p)=>sum.add(p),new Vector3()).divideScalar(points.length)
  const g=new ConvexGeometry(points),{position,normal}=g.attributes,planes=[],heat=[]
  for(let i=0;i<position.count;i++){
    const p=new Vector3().fromBufferAttribute(position,i)
    const n=new Vector3().fromBufferAttribute(normal,i)
    if(i%3===0)planes.push({n,limit:n.dot(p),pad:.3+.54*Math.abs(n.y)})
    const inside=clamp((inner+.94-Math.abs(p.x))*1.08)
    heat.push(inside*(.95-.62*clamp(p.y/h)),p.y/h)
  }
  g.setAttribute('scoria',new Float32BufferAttribute(heat,2))
  g.translate(-centre.x,-centre.y,-centre.z)
  fountainGeometry[name]=g
  blocks[name]={centre,points,planes}
}

// A single faceted bead stretches along the instantaneous velocity. The
// broad belly follows the narrow nose into the air and pinches off above it.
const bead=[]
for(let i=0;i<6;i++){
  const a=Math.PI*i/3
  bead.push(new Vector3(.53*Math.sin(a),-.11+.08*Math.cos(3*a),.48*Math.cos(a)),
    new Vector3(.34*Math.sin(a+.26),.29,.39*Math.cos(a+.26)))
}
bead.push(new Vector3(-.06,.54,.04),new Vector3(.04,-.57,-.04))
export const meltBead=new ConvexGeometry(bead)
export const meltRun=new CylinderGeometry(1,1,1,7,1,true).translate(0,.5,0).toNonIndexed()
meltRun.computeVertexNormals()
const shear=new Matrix4()
const pool=[]
for(let i=0;i<11;i++){
  const a=2*Math.PI*i/11,extent=1+.08*Math.sin(4*a)
  pool.push(new Vector3(2.45*Math.sin(a)*extent,0,3.35*Math.cos(a)*extent),
    new Vector3(1.49*Math.sin(a),.27+.045*Math.sin(a*3),1.77*Math.cos(a)))
}
pool.push(new Vector3(0,.43,0),new Vector3(0,-.9,0))
export const meltPool=new ConvexGeometry(pool)

export function seedFountain(tile){
  const r=random(tile.i+857,tile.j-2761)
  if(tile.kind==='desert' || r()>(tile.iron?.055:tile.columns.length?.17:.34))return
  for(let i=0;i<40;i++){
    const x=tile.x+58*r()-29,z=tile.z+58*r()-29
    if(faultDistance(x,z)>.094)continue
    const s=.87+.36*r(),y=elevation(tile.land,x,z)
    if(Math.hypot(x,z-33)<13*s ||
      tile.columns.some(v=>Math.hypot(v.x-x,v.z-z)<v.w*.57+9*s) ||
      tile.objects.some(v=>Math.hypot(v.x-x,v.z-z)<v.w*.73+8*s) ||
      tile.giants?.some(v=>Math.hypot(v.x-x,v.z-z)<v.radius+9*s))continue
    // Fit the long axis to the glowing fault on both sides of the mouth.
    let yaw=0,best=Infinity
    for(let k=0;k<16;k++){
      const a=(k-8)*Math.PI/16,dx=2*s*Math.sin(a),dz=2*s*Math.cos(a)
      const score=faultDistance(x+dx,z+dz)+faultDistance(x-dx,z-dz)
      if(score<best){yaw=a;best=score}
    }
    const c=Math.cos(yaw),sn=Math.sin(yaw)
    const X=v=>x+s*(c*v.x+sn*v.z),Z=v=>z+s*(c*v.z-sn*v.x)
    const level=v=>Math.abs(elevation(tile.land,X(v),Z(v))-y)<.41*s
    if(!pool.every(level) || !Object.values(blocks).every(b=>b.points.every(level)))continue
    const parts=Object.entries(blocks).map(([name,{centre:v}])=>
      [name,X(v),y+s*v.y,Z(v),s,s,s,0x442839,yaw])
    tile.fountain={type:'fountain',x,y,z,yaw,s,parts,tile,w:12*s,d:12*s,h:3.42*s,
      period:3.8+r()*1.9,phase:r(),hit:false}
    tile.objects.push(tile.fountain)
    return
  }
}

export const fountainHit=(o,p,dx,dz,ds)=>rockHit(blocks,o,p,dx,dz,ds)
export const fountainDistance=(o,p)=>rockDistance(blocks,o,p)

// Sample the pressure at the time of emission. A pulse takes time to
// reach its crest, and airborne drops keep flying after the vent breaks.
export function pulse(o,time){
  const t=(time/o.period+o.phase)%1
  const u=t<0?t+1:t
  return smooth(.075,.29,u)*(1-smooth(.39,.61,u))+.31*smooth(.64,.7,u)*(1-smooth(.7,.79,u))
}

// Each row gives the azimuth, launch height, horizontal speed, width,
// and delay of one tongue rising out of the same fissure.
const tongues=[
  [.38,10.9,2.42,1.35,0],[-1.57,6.7,4.41,.79,.15],
  [1.63,5.1,5.3,.7,.27],[2.94,3.87,4.3,.58,.07],
]
function jet(b,o,time,reduced,index){
  const [angle,apex,speed,width,delay]=tongues[index]
  const {s,x,y,z}=o,a=o.yaw+angle
  const step=reduced?.09:.056
  const count=Math.ceil(1.8/step)
  const tick=Math.floor((time-delay)/step)
  let px=x+Math.sin(a)*.54*s,py=y+.14*s,pz=z+Math.cos(a)*.54*s,radius=0
  let wind=o.wind,joined=false
  for(let j=0;j<count;j++){
    const born=(tick-j)*step+delay
    if(o.hit && born>=o.stop)continue
    const age=time-born,u=pulse(o,born-delay)
    if(u<.015)continue
    const power=u*(reduced?.58:1)
    const drift=.14*Math.sin(4*born+angle)+.09*Math.sin(13*born)
    const h=apex*power*(1+drift)*s
    const rise=Math.sqrt(2*GRAVITY*h),vy=rise-GRAVITY*age
    const reach=speed*Math.sqrt(power*s)
    while(wind && born<wind.time)wind=wind.previous
    const gust=wind?wind.speed*smooth(0,.12,born-wind.time)*(1-smooth(.12,.43,born-wind.time)):0
    const cross=Math.sin(a+drift)*reach+(gust?wind.x*gust:0)
    const along=Math.cos(a+drift)*reach+(gust?wind.z*gust:0)
    const X=x+Math.sin(a)*.54*s+cross*age,Z=z+Math.cos(a)*.54*s+along*age
    const Y=y+.29*s+age*(rise-.5*GRAVITY*age)
    if(vy<0 && Y<elevation(o.tile.land,X,Z))continue
    const f=clamp(age*GRAVITY/(2*rise)),up=1-smooth(.21,.48,f)
    const size=width*s*(.48+.52*power)*(.43+.57*up)*(1+.21*Math.sin(28*born))
    const color=f>.71?0xe3340b:f>.48?0xff5909:index===0?0xffbc25:0xff7d10
    if(f<.45 && Y>py+.005 && (radius || j===0)){
      // Join the actual positions of two successive parcels. Store the
      // radii of the two horizontal rings on the transverse matrix axes.
      const tip=size*(.61-.27*smooth(.29,.45,f))
      shear.set(radius || size*.72,X-px,0,px, 0,Y-py,0,py, 0,Z-pz,tip,pz, 0,0,0,1)
      b.transform=shear
      b.put('meltRun',0,0,0,1,1,1,color)
      b.transform=null
      radius=tip
      joined=true
      px=X; py=Y; pz=Z
    }else{
      if(joined)b.put('meltBead',px,py,pz,radius*2.2,radius*2.9,radius*2.2,color,a)
      joined=false
      // After shutoff the tail lifts clear of the pool. Use this parcel
      // as the next anchor instead of stretching the column to the ground.
      px=X; py=Y; pz=Z
      radius=f<.4?size*.47:0
      const speed=Math.hypot(cross,along)
      const length=size+step*Math.hypot(vy,speed)*(.36+.33*up)
      b.put('meltBead',X,Y,Z,size,length,size,color,Math.atan2(cross,along),Math.atan2(speed,vy))
    }
  }
}

// Shorter, faster drops break away from the edges of the sheet.
function spray(b,o,time,reduced){
  const step=reduced?.19:.048,tick=Math.floor(time/step)
  for(let j=0;j<1.52/step;j++){
    const k=tick-j,born=k*step,age=time-born
    if(o.hit && born>=o.stop)continue
    const power=pulse(o,born)*(reduced?.51:1)
    if(power<.03)continue
    const a=o.yaw+k*2.4,scale=Math.sqrt(power*o.s)
    const vx=scale*(6+2.6*Math.sin(3.9*k)),vy=scale*(21+8*Math.cos(1.42*k))
    const travel=vx*age+.64*o.s
    const x=o.x+Math.sin(a)*travel,z=o.z+Math.cos(a)*travel
    const y=o.y+.38*o.s+age*(vy-.5*GRAVITY*age)
    if(y<=elevation(o.tile.land,x,z))continue
    const w=o.s*(.14+.08*Math.cos(1.8*k))
    b.put('meltBead',x,y,z,w,w*1.88,w,age*GRAVITY>vy?0xff4e10:0xffb327,a,Math.atan2(vx,vy-age*GRAVITY))
  }
}

export function drawFountain(b,o,time,reduced,icon=false,far=false){
  const {x,y,z,s,yaw}=o
  const t=icon?(.43-o.phase)*o.period:time
  const heat=o.hit?1-smooth(o.stop,o.stop+1.8,t):1
  if(!heat)return
  const p=pulse(o,t)
  b.put('meltPool',x,y+.04*s,z,s*heat,s*(.53+.28*p+.07*Math.sin(9*t))*heat,s*heat,0xff650b,yaw)
  for(let i=0;i<(reduced?2:4);i++)jet(b,o,t,reduced,i)
  if(!far && !icon)spray(b,o,t,reduced)
}

// A disturbance only bends material emitted after it. Drops already in
// flight continue on their original trajectories.
function surge(wave,o,nx,nz,reduced,force){
  const r=random(51*o.x,113*o.z),power=force*(reduced?.49:1)
  let largest
  for(let i=0;i<(reduced?7:22);i++){
    const a=i*2.4,drift=(4+9*r())*power,d=(.1+.31*r())*o.s
    const b=wave.chip(o.x+.45*Math.sin(a),o.y+.36*o.s,o.z+.45*Math.cos(a),
      nx*9*power+Math.sin(a)*drift,(6+13*r())*power,nz*9*power+Math.cos(a)*drift,
      d,d*(1.12+r()),d,i%3?0xff7a14:0xffc52b,r,o.y,'meltBead')
    b.gravity=GRAVITY
    b.bounce=false
    b.life=1.16
    if(!largest || d>largest.w)largest=b
  }
  // One landing per surge, following the largest drop to the terrain.
  largest.fountainDrop=true
}

export function bendFountain(wave,o,nx,nz,reduced,listener,onBreak){
  if(o.hit || o.wind && wave.time-o.wind.time<.82)return false
  const previous=o.wind
  if(previous?.previous)previous.previous.previous=null
  o.wind={time:wave.time,x:nx,z:nz,speed:reduced?5:12,previous}
  surge(wave,o,nx,nz,reduced,.81)
  if(onBreak)fountainSound(listener,onBreak,'fountainFlow',o.x,o.y,o.z,.72+.28*pulse(o,wave.time))
  return true
}

// The pool does not block movement. Sweep in the local ellipse, including
// strides whose start and end are both outside the molten surface.
export function crossPool(wave,o,p,dx,dz,ds,reduced){
  if(o.hit || p.y>o.y+.77*o.s || p.y<o.y-1 || Math.hypot(p.x-o.x,p.z-o.z)>ds+3.6*o.s)return
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  const x=((p.x-o.x)*c-(p.z-o.z)*sn)/2.06,z=((p.z-o.z)*c+(p.x-o.x)*sn)/3
  const vx=(dx*c-dz*sn)/2.06,vz=(dz*c+dx*sn)/3
  const t=clamp(-(x*vx+z*vz)/(vx*vx+vz*vz),0,ds)
  if(Math.hypot(x+t*vx,z+t*vz)<o.s)return bendFountain(wave,o,dx,dz,reduced)
}

function fountainSound(p,onBreak,kind,x,y,z,weight=1){
  x-=p.x
  z-=p.z
  onBreak(kind,Math.hypot(x,y-p.y,z),x*Math.cos(p.yaw)+z*Math.sin(p.yaw),weight)
}

export function breakFountain(wave,o,nx,nz,reduced,whole,target,listener,onBreak){
  if(o.hit)return false
  const r=random(67*o.x,151*o.z),power=reduced?.54:1
  let count=0,sumX=0,sumY=0,sumZ=0
  for(let i=o.parts.length-1;i>=0;i--){
    const part=o.parts[i],[name,x,y,z,s,,,color,yaw]=part
    const u=(x-o.x)/s,v=(z-o.z)/s
    if(!whole && (target?part!==target:u*nx+v*nz>0))continue
    o.parts.splice(i,1)
    count++
    sumX+=x
    sumY+=y
    sumZ+=z
    const push=whole?10:15
    const b=wave.chip(x,y,z,(push*nx+3*u)*power,(11+6*r())*power,
      (push*nz+3*v)*power,s,s,s,color,r,o.y,name,true)
    b.yaw=yaw
    b.turn=power*(r()<.5?-1:1)*(2+r()*2)
    b.gravity=GRAVITY
    b.life=1.45
    for(let j=0;j<(reduced?2:6);j++){
      const d=(.17+.46*r())*s,a=j*2.4
      wave.chip(x,y+.67,z,(nx*8+Math.cos(a)*9)*power,(5+12*r())*power,
        (nz*8+Math.sin(a)*9)*power,d,d*.8,d*1.25,j%2?color:0xff690e,r,o.y,j%2?'stone':'cinder')
    }
  }
  if(!count)return false
  if(!o.parts.length){
    o.hit=true
    o.stop=wave.time
    surge(wave,o,nx,nz,reduced,1.42)
    wave.record?.(o)
  }else bendFountain(wave,o,nx,nz,reduced)
  if(onBreak){
    if(o.hit)fountainSound(listener,onBreak,'fountain',o.x,o.y,o.z)
    else fountainSound(listener,onBreak,'fountainRim',sumX/count,sumY/count,sumZ/count)
  }
  return true
}
