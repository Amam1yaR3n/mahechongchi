import { BufferGeometry, Float32BufferAttribute } from 'three'
import { clamp, random } from './rules.js'
import { shoreDistance } from './terrain.js'
import { impactSplash } from './sea-reptile.js'

// Two mineral chimneys share a foot below the waterline. These profiles
// drive the faceted shell, the exposed throat and the collision slices.
const sides=7, step=2*Math.PI/sides
const slate=0x393348, charcoal=0x272738, copper=0xbf7741, ochre=0xf3b550
const scale=0xb5d1bc, salt=0xffedbe, inside=0x181934
// Height, radius, eccentricity, tint of the strip above this ring.
const stem=[
  [-1.6,2.92,0,charcoal],[.65,2.25,0,slate],[1.5,1.87,.16,slate],
  [1.86,1.97,.18,copper],[2.05,1.82,.20,charcoal],[3.73,1.36,.35,slate],
  [4.35,1.55,.32,scale],[4.62,1.38,.32,ochre],
]
const lip=[
  stem.at(-1),[4.87,1.45,.29,copper],[5.08,1.47,.22,slate],
  [5.89,1.2,.05,scale],[6.17,1.45,0,salt],[6.49,1.36,0,ochre],
]
const irregular=[1.04,.92,1.11,.94,1.06,.9,1.01]
const edges=irregular.map((r,i)=>{
  const j=(i+1)%sides, x=Math.sin(step*i)*r,z=Math.cos(step*i)*r
  const nx=z-Math.cos(step*j)*irregular[j],nz=Math.sin(step*j)*irregular[j]-x
  return {nx,nz,dot:nx*x+nz*z,pad:.3*Math.hypot(nx,nz)}
})
const seam=[.08,-.12,.14,-.035,.105,-.15,.028]
const heights=[0,stem.at(-1)[0]+Math.max(...seam),lip.at(-1)[0]+Math.max(...seam)]
const pivot=[1.5,5.55]
function tube(rows,centre) {
  const positions=[],tints=[]
  function face(a,b,c,color) {
    positions.push(...a,...b,...c)
    for(let k=0;k<3;k++) tints.push((color>>16)/255,((color>>8)&255)/255,(color&255)/255)
  }
  function loop([y,r,x]) {
    return irregular.map((f,i)=>[x+Math.sin(step*i)*r*f,y-centre+seam[i],Math.cos(step*i)*r*f])
  }
  const [y,,x]=rows.at(-1),[y0,,x0]=rows[0]
  // Continue across the broken edge, down the bore, and under the base.
  const section=[...rows,[y,.67,x,inside],[y0,.67,x0,charcoal]]
  for(let k=0;k<section.length;k++){
    const low=loop(section[k]),high=loop(section[(k+1)%section.length])
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides, tint=section[k][3]
      face(low[i],low[j],high[i],tint)
      face(high[i],low[j],high[j],tint)
    }
  }
  return geometry(positions,tints)
}
function geometry(points,tints) {
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('deposit',new Float32BufferAttribute(tints,3))
  g.computeVertexNormals()
  return g
}

// Irregular column of aerated water. The crests stretch with each pulse.
function jet() {
  const points=[],tints=[]
  const rows=[[0,.47],[.46,.36],[.78,.57],[.94,.89]]
  const rings=rows.map(([h,r],k)=>irregular.map((f,i)=>[
    Math.sin(i*step)*r*f,h+seam[i]*h*h,Math.cos(i*step)*r*f]))
  function point(p) {
    const u=clamp(p[1])
    points.push(...p)
    tints.push(.19+.74*u,.79+.21*u,.88+.12*u)
  }
  for(let k=0;k<rows.length;k++){
    const a=rings[k]
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides
      point(a[i]); point(a[j])
      if(k===rows.length-1) point([0,.81,0])
      else {
        const b=rings[k+1]
        point(b[i]); point(b[i]); point(a[j]); point(b[j])
      }
    }
  }
  return geometry(points,tints)
}
export const hydroGeometry={
  smokerBase:tube(stem,pivot[0]),smokerLip:tube(lip,pivot[1]),brine:jet(),
}

export function seedSmoker(tile) {
  if(tile.kind!=='sea')return
  const r=random(tile.i-227,tile.j+1457)
  // Favour the gaps in the island chains, leaving open water between them.
  if(r()>(tile.vents.length ? .41 : .84))return
  for(let k=0;k<14;k++){
    const x=tile.x+64*r()-32,z=tile.z+64*r()-32
    if(shoreDistance(tile.grid,x,z)<16 ||
      tile.vents.some(v=>Math.hypot(v.x-x,v.z-z)<v.w*.68+13) ||
      tile.bombs?.some(b=>Math.hypot(b.endX-x,b.endZ-z)<12))continue
    const yaw=r()*Math.PI*2, size=.85+.42*r(), parts=[]
    function pipe(offset,s,a) {
      const X=x+Math.sin(yaw)*offset*size,Z=z+Math.cos(yaw)*offset*size
      const pieces=['smokerBase','smokerLip'].map((type,i)=>
        [type,X,pivot[i]*s,Z,s,s,s,0xffffff,a])
      parts.push(...pieces)
      return {x:X,z:Z,s,yaw:a,pieces,phase:r(),period:2.9+r()*1.5}
    }
    const pipes=[pipe(0,size,yaw+.75),pipe(3.29,size*(.49+.17*r()),yaw-1.4)]
    const o={type:'smoker',x,y:0,z,w:9.8*size,d:9.8*size,h:heights[2]*size,tile,parts,pipes,hit:false}
    tile.objects.push(o)
    tile.smoker=o
    return
  }
}

// The runner can pass through a jet without damaging the chimney. Both
// drawing and the entry sound use the shortened, pulsing water column.
function spout(pipe,time,reduced,icon=false) {
  const {x,z,s,yaw,phase,period,pieces}=pipe
  const low=pieces.length===1, t=icon?.46:(time/period+phase)%1
  const pulseAt=age=>Math.sin(Math.PI*clamp(((t+1-age/period)%1-.13)/.67))**4
  const pulse=pulseAt(0)
  const heightAt=power=>(low?.47:1)*(1.02+(reduced?2.4:6.4)*power)
  const X=x+(low?.32*s*Math.cos(yaw):0), Z=z-(low?.32*s*Math.sin(yaw):0)
  const y=(low?4.62:6.49)*s, width=s*(.71+.35*pulse)
  return {X,Z,y,width,pulse,pulseAt,heightAt,height:s*heightAt(pulse)}
}

export function jetEntry(o,p,dx,dz,ds,time,reduced) {
  if(o.hit || p.y<1 || Math.hypot(p.x-o.x,p.z-o.z)>ds+o.w*.5+.5)return null
  for(const pipe of o.pipes){
    if(!pipe.pieces.length)continue
    const {X,Z,y,width,height,pulse}=spout(pipe,time,reduced)
    if(p.y<y || p.y>y-.46*pipe.s+.94*height)continue
    const x=X-p.x,z=Z-p.z,r=.3+.53*width
    const along=x*dx+z*dz,side=x*dz-z*dx
    // Only an outside-to-inside crossing, even on very short steps.
    if(along<=0 || Math.abs(side)>r || x*x+z*z<=r*r)continue
    if(along-Math.sqrt(r*r-side*side)<=ds)return pulse
  }
  return null
}

export function drawSpouts(b,o,time,reduced,icon=false) {
  if(o.hit)return
  for(const pipe of o.pipes) {
    const {x,z,s,yaw,phase,pieces}=pipe
    if(!pieces.length)continue
    const {X,Z,y,width,height,pulseAt,heightAt}=spout(pipe,time,reduced,icon)
    b.put('brine',X,y-.46*s,Z,width,height,width,0xffffff,yaw)
    if(icon)continue
    for(let i=0;i<sides;i++) {
      const a=yaw+(i+.5)*step, distance=(2.44+.19*Math.sin(time*2+i))*s
      const foam=(.63+.32*Math.sin(3*i+time*1.75))*s
      b.put('ventFoam',x+Math.sin(a)*distance,.043,z+Math.cos(a)*distance,
        2.55*s,.12+foam*.21,foam*1.56,i%3?0xd6ffff:0x84d6df,a)
    }
    // The mineral opening stays fixed. Ejected droplets follow ballistic
    // arcs and disperse as the jet loses pressure.
    for(let i=0;i<(reduced?4:12);i++){
      const u=(time*1.36+i*.618+phase)%1, a=i*2.4+yaw
      const age=u/1.36, power=pulseAt(age), launch=heightAt(power)
      const reach=s*(.24+age*(1.25+launch*.35)),d=s*(.09+.2*(1-u))*(.62+power)
      const Y=y+s*(launch*.66+age*(3+launch*.76)-age*age*10)
      b.put('stone',X+Math.sin(a)*reach,Y,Z+Math.cos(a)*reach,d,d*1.45,d,0xe1ffff,a,u*3)
    }
    for(let i=0;i<(reduced?2:4);i++) {
      const u=(time*.68+i*.25+phase)%1
      const reach=s*(u*u*2.1+.44*Math.sin(4*i+phase))
      const w=s*(1.16+u*2.09)*Math.sin(u*Math.PI)**.62
      const rise=heightAt(pulseAt(u/.68))*.85+.32+u*3.84
      b.put('ventSteam',X+reach,y+s*rise,Z+.36*s*Math.cos(3*i),
        w,1.16*w,w,0xe2f4fb,i+u)
    }
  }
}

// Measure the launch pulse to the surviving pipes, excluding the empty
// corners of the broad-phase box and the space left by a detached pipe.
export function smokerDistance(o,p) {
  let nearest=Infinity
  for(const {x,z,s,pieces} of o.pipes){
    if(!pieces.length)continue
    const h=heights[pieces.length]*s
    const radial=Math.max(0,Math.hypot(x-p.x,z-p.z)-2.44*s)
    nearest=Math.min(nearest,Math.hypot(radial,Math.max(0,p.y-h,-p.y-2)))
  }
  return nearest
}

// Clip the runner's path against the seven sides at the height of the
// occupied band. Water, droplets and the mineral plume have no collision.
export function smokerHit(o,p,dx,dz,ds) {
  if(o.hit || p.y>o.h || Math.hypot(p.x-o.x,p.z-o.z)>ds+o.w*.5+.45)return null
  let nearest=null
  for(const pipe of o.pipes){
    const {x,z,yaw,s,pieces}=pipe
    const c=Math.cos(yaw),sn=Math.sin(yaw)
    const X=(p.x-x)*c-(p.z-z)*sn,Z=(p.z-z)*c+(p.x-x)*sn
    const vx=dx*c-dz*sn,vz=dz*c+dx*sn
    for(let layer=0;layer<pieces.length;layer++){
      const rows=layer?lip:stem
      for(let k=1;k<rows.length;k++){
        const [h0,r0,x0]=rows[k-1],[h1,r1,x1]=rows[k]
        const lo=Math.max(h0,p.y/s),hi=Math.min(h1,(p.y+1.65)/s)
        if(lo>hi)continue
        const u=(lo-h0)/(h1-h0),v=(hi-h0)/(h1-h0)
        let enter=0,exit=ds
        for(const {nx,nz,dot,pad} of edges){
          const delta=(r1-r0)*dot+(x1-x0)*nx
          const limit=s*(r0*dot+x0*nx+Math.max(u*delta,v*delta))
          const gap=X*nx+Z*nz-limit-pad, rate=vx*nx+vz*nz
          if(rate<0)enter=Math.max(enter,-gap/rate)
          else if(rate>0)exit=Math.min(exit,-gap/rate)
          else if(gap>0)exit=-1
          if(enter>exit)break
        }
        if(enter<=exit && (!nearest || enter<nearest.travel))nearest={pipe,layer,travel:enter}
      }
    }
  }
  return nearest
}

// A crown can be knocked off without dislodging the chimney. Destroying
// the main foot also undermines the smaller outgrowth beside it.
export function breakSmoker(wave,world,o,whole,nx,nz,reduced,struck) {
  if(o.hit)return false
  const r=random(o.x*43,o.z*53), power=reduced?.45:1
  let changed=false
  for(const pipe of o.pipes){
    if(struck && struck!==pipe && !(whole && struck===o.pipes[0]))continue
    const pieces=pipe.pieces.splice(whole?0:1)
    if(!pieces.length)continue
    changed=true
    for(const part of pieces){
      o.parts.splice(o.parts.indexOf(part),1)
      const [type,x,y,z,w,h,d,color,yaw]=part, cap=type==='smokerLip'
      const push=(cap?11:6)*power, side=(r()-.5)*9*power
      const b=wave.chip(x,y,z,nx*push-nz*side,(cap?11:7)*power,nz*push+nx*side,
        w,h,d,color,r,-3*h,type,true)
      b.yaw=yaw
      b.turn=(cap?5:3)*power*(r()<.5?1:-1)
      b.life=1.45
      b.gravity=32
    }
    for(let i=0;i<(reduced?3:9);i++){
      const a=r()*6.28,d=(.14+r()*.45)*pipe.s
      const chip=wave.chip(pipe.x,pipe.s*4.6,pipe.z,(nx*9+Math.sin(a)*8)*power,
        (3+r()*11)*power,(nz*9+Math.cos(a)*8)*power,d,d*.72,d*1.3,i%3?slate:ochre,r,0,'stone')
      chip.bounce=false
    }
  }
  if(!changed)return false
  o.h=Math.max(...o.pipes.map(p=>heights[p.pieces.length]*p.s))
  if(!o.parts.length){
    o.hit=true
    wave.record?.(o)
  }
  if(whole)impactSplash(wave,world,struck?.x??o.x,struck?.z??o.z,Math.atan2(nx,nz),
    'belly',(reduced?.33:.71)*(o.hit?1:.6),reduced,r)
  world.dirty=true
  return true
}
