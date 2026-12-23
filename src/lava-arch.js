import { Float32BufferAttribute, Vector3 } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { rockHit, rockDistance } from './rock-hull.js'
import { random } from './rules.js'
import { elevation, shoreDistance } from './terrain.js'

// Traverse the arch from the low shoulder to the high one. Each joint
// specifies outer rim, soffit, half depth and offset in the rock face.
const profile=[
  [-12,-1.35, -4.45,-1.35, 4.13,.12],
  [-9.68,2.85, -5.29,2.07, 2.95,-.15],
  [-9.9,5.72, -4.53,4.68, 3.18,.06],
  [-6.93,9.8, -3.56,5.65, 2.57,.43],
  [-2.92,10.1, -1.18,6.68, 1.98,.27],
  [1.74,12.6, .94,7.52, 2.48,-.36],
  [6.88,11.45, 3.1,6.35, 2.93,-.13],
  [8.05,7.32, 4.38,4.43, 2.37,.15],
  [9.64,4.7, 5.43,2.8, 3.2,.57],
  [11.7,-1.35, 4.18,-1.35, 4.54,.35],
]
const rings=profile.map(([ox,oy,ix,iy,w,z],i)=>{
  const at=(u,d)=>new Vector3(ox+(ix-ox)*u,oy+(iy-oy)*u,z+w*d)
  const skew=.09*Math.sin(i*2.45)
  return [at(0,-.38),at(.24+skew,-1),at(.78+skew,-.84),at(1,-.33),
    at(1,.29),at(.69-skew,.92),at(.29-skew,1.07),at(0,.46+skew)]
})
const crust=[0x50303a,0x67404a,0x774745,0x583645,0x52333e,0x754442,0x563541,0x673842,0x462c37]
const joints=[0,.10,0,.22,0,.13,0,0,.17,0]
const ridges=[
  [[-10.7,1.48,2.95],[-7.58,1.1,4.23]],
  [[-8.41,4.65,-3.57]],
  [[-7.63,7.15,3.83]],
  [[-5.89,10.73,-.87]],
  [[-.57,10.38,2.96]],
  [[5.44,10.31,-3.54]],
  [[8.27,9.26,-.23]],
  [[6.5,5.35,3.44]],
  [[10.97,2.7,-2.54],[8.9,1.72,4.87]],
]
const blocks={}
export const archGeometry={}
for(let i=0;i<crust.length;i++){
  const name='archRock'+i, points=rings[i].concat(rings[i+1])
  for(const peak of ridges[i])points.push(new Vector3(...peak))
  const centre=points.reduce((v,p)=>v.add(p),new Vector3()).multiplyScalar(1/points.length)
  const shape=new ConvexGeometry(points)
  const {position,normal}=shape.attributes, planes=[], heat=[]
  // A hairline of hot rock tapers away from the opening. When a segment
  // separates, its freshly exposed cross section reveals the same seam.
  const k=joints[i]?i:i+1
  const [ox,oy,ix,iy]=profile[k],len=Math.hypot(ix-ox,iy-oy)
  for(let j=0;j<position.count;j++){
    const p=new Vector3().fromBufferAttribute(position,j)
    const dx=(p.x-ox)/len,dy=(p.y-oy)/len
    const dist=Math.abs(dx*(iy-oy)-dy*(ix-ox))
    const depth=(dx*(ix-ox)+dy*(iy-oy))/len
    heat.push(dist<.0001?0:Math.max(1.85,dist),joints[k]*depth)
    if(j%3===0){
      const n=new Vector3().fromBufferAttribute(normal,j)
      planes.push({n,limit:n.dot(p),pad:.54*Math.abs(n.y)+.3})
    }
  }
  shape.setAttribute('vein',new Float32BufferAttribute(heat,2))
  shape.translate(-centre.x,-centre.y,-centre.z)
  archGeometry[name]=shape
  blocks[name]={centre,planes,index:i,side:i<2?-1:i>6?1:0}
}

function makeArch(tile,x,y,z,s,yaw) {
  const c=Math.cos(yaw),sn=Math.sin(yaw),parts=[]
  for(const [name,{centre:v,index}] of Object.entries(blocks)){
    parts.push([name,x+s*(c*v.x+sn*v.z),y+s*v.y,z+s*(c*v.z-sn*v.x),s,s,s,crust[index],yaw])
  }
  return {type:'lavaArch',tile,x,y,z,w:26*s,d:26*s,h:12.6*s,s,yaw,parts,hit:false,fallen:false}
}

export function seedArch(tile){
  if(tile.kind==='sea')return
  const r=random(tile.i+379,tile.j-2183)
  if(r()>(tile.vents.length?.14:.29))return
  for(let i=0;i<14;i++){
    const x=tile.x+52*r()-26,z=tile.z+52*r()-26,s=.84+.36*r()
    const y=elevation(tile.land,x,z),yaw=(r()-.5)*1.35+(r()<.18?Math.PI/2:0)
    const c=Math.cos(yaw),sn=Math.sin(yaw)
    if(shoreDistance(tile.grid,x,z)>-15*s || Math.hypot(x,z-33)<16*s ||
      tile.vents.some(v=>Math.hypot(v.x-x,v.z-z)<v.w*.68+14*s) ||
      tile.giants?.some(g=>Math.hypot(g.x-x,g.z-z)<g.radius+15*s) ||
      tile.bombs?.some(b=>Math.hypot(b.endX-x,b.endZ-z)<15*s))continue
    // Reserve the two approaches as well as the actual footprint.
    if(tile.objects.some(o=>{
      const u=Math.abs((o.x-x)*c-(o.z-z)*sn),v=Math.abs((o.x-x)*sn+(o.z-z)*c)
      const pad=.6*o.w+1
      return u<12*s+pad && v<5*s+pad || u<4.6*s+pad && v<13*s+pad
    }))continue
    const level=(u,v)=>Math.abs(elevation(tile.land,x+s*(c*u+sn*v),z+s*(c*v-sn*u))-y)<.65*s
    if(![-11,-6,0,6,11].every(u=>level(u,-3)&&level(u,3)))continue
    tile.arch=makeArch(tile,x,y,z,s,yaw)
    tile.objects.push(tile.arch)
    return
  }
}

export function drawArchShadow(b,o) {
  for(const part of o.parts){
    const {index}=blocks[part[0]]
    if(index!==0 && index!==8)continue
    const [,x,,z,s]=part
    b.put('sandShadow',x,elevation(o.tile.land,x,z)+.05,z,12*s,1,11*s,0x341c29,o.yaw)
  }
  if(!o.fallen)b.put('sandShadow',o.x,o.y+.046,o.z,24*o.s,1,7*o.s,0x4d2530,o.yaw)
}

export function archHit(o,p,dx,dz,ds) {
  const hit=rockHit(blocks,o,p,dx,dz,ds)
  if(!hit)return null
  const {side,index}=blocks[hit.part[0]]
  return {side,index,travel:hit.travel}
}
export const archDistance=(o,p)=>rockDistance(blocks,o,p)

export const archCrown={side:0,index:4}

// An isolated pier should sound at its own foot, not in the empty opening.
// Preserve the pre-impact state to distinguish a full fall from clearing stumps.
export function sweepArch(wave,o,nx,nz,reduced,whole,listener,onBreak){
  const fallen=o.fallen
  const foot=o.parts.length===2 && o.parts.find(a=>a[0]==='archRock0'||a[0]==='archRock8')
  if(!breakArch(wave,o,nx,nz,reduced,whole?null:archCrown))return false
  if(onBreak){
    const x=(foot?foot[1]:o.x)-listener.x,z=(foot?foot[3]:o.z)-listener.z
    const side=x*Math.cos(listener.yaw)+z*Math.sin(listener.yaw)
    onBreak(fallen?'archPier':whole?'lavaArch':'archCrown',Math.hypot(x,z),side,foot ? .76 : 1)
  }
  return true
}

// The crack travels away from the strike. Removing a pier also drops
// the span, leaving the opposite pier standing. A strong blast takes both.
export function breakArch(wave,o,nx,nz,reduced,impact=null){
  if(o.hit)return false
  const r=random(o.x*47,o.z*107),power=reduced?.5:1
  let changed=false
  for(let i=o.parts.length-1;i>=0;i--){
    const [name,x,y,z,s,,,color,yaw]=o.parts[i],{index,side}=blocks[name]
    if(impact && side && side!==impact.side)continue
    changed=true
    o.parts.splice(i,1)
    const distance=impact?Math.abs(index-impact.index):0
    const push=(side?11:3+r()*4)*power/(1+.25*distance)
    const drift=(r()-.5)*6*power
    const b=wave.chip(x,y,z,nx*push-nz*drift,(side?8:1+r()*4)*power,
      nz*push+nx*drift,s,s,s,color,r,o.y,name,true)
    b.yaw=yaw
    b.turn=(r()<.5?-1:1)*(1.35+r()*1.78)*power
    b.delay=distance*.039
    b.gravity=31
    b.life=1.9
    b.floor=o.y+1.25*s
    if(distance===0 || !side && !reduced){
      for(let j=0;j<(reduced?2:6);j++){
        const a=r()*Math.PI*2,d=(.12+r()*.51)*s
        const chip=wave.chip(x,y,z,(nx*8+Math.cos(a)*9)*power,(3+r()*12)*power,
          (nz*8+Math.sin(a)*9)*power,d,d*.63,d*1.42,j===0?0xff641a:color,r,o.y,j===0?'cinder':'stone')
        chip.delay=b.delay
      }
    }
  }
  if(!changed)return false
  if(!o.fallen)wave.record?.(o)
  o.fallen=true
  o.hit=!o.parts.length
  o.h=o.hit?0:Math.max(...o.parts.map(a=>blocks[a[0]].side===1?7.32:5.72))*o.s
  return true
}
