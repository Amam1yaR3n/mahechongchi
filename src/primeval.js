import { impactSplash } from './sea-reptile.js'
import { BufferGeometry, Float32BufferAttribute, CylinderGeometry } from 'three'
import { clamp, hash, random } from './rules.js'
import { elevation, shoreDistance } from './terrain.js'

// Every leaf starts at the petiole and grows along local +Z. The same
// geometry can pivot in the crown and come away intact in a gust.
function foliage(build) {
  const points = [], tones = []
  build((a,b,c,tint=1) => {
    points.push(...a,...b,...c)
    tones.push(tint,tint,tint)
  })
  const g = new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('foliage',new Float32BufferAttribute(tones,1))
  g.computeVertexNormals()
  return g
}

function frond(fern) {
  return foliage(face => {
    const count = fern ? 10 : 6
    const at = (t,x,lift=0) => [x,t*(fern ? 1.14-1.43*t : .74-.61*t)+lift,t]
    for (let i=0; i<count; i++) {
      const t=i/count, u=(i+1)/count
      const spread = Math.sin(Math.PI*(.08+t*.9))**.68
      const half = (fern ? .025 : .092)*spread
      const tip = i===count-1 ? 0 : half*(1-.45*t)
      for (const s of [-1,1]) {
        const a=at(t,0,.016), b=at(u,0,.016), c=at(t,s*half), d=at(u,s*tip)
        const tone = .78+.33*t+.07*s
        face(a,b,c,tone)
        if (tip) face(c,b,d,tone)
        if (!i) continue
        // Deep gaps between the pinnae read even against the bright sky.
        const end = at(t+.103+.033*t,s*spread*(fern ? .235 : .19),.024*s-.04*t)
        face(c,fern ? at(t+.064,s*half) : d,end,tone+.09)
        if (fern) face(c,end,at(t+.035,s*spread*.171,-.015),tone-.08)
      }
    }
  })
}

// Horizontally layered, upswept branch whorls, with long gaps between
// the lower boughs.
function whorl(distant=false) {
  return foliage(face => {
    const at = (t,r,h) => [r*Math.sin(t),h,r*Math.cos(t)]
    for (let i=0; i<8; i++) {
      const a = i*Math.PI/4, r=.87+.14*Math.sin(i*7)
      const base=[0,0,0], mid=at(a,r*.63,.34), end=at(a,r,.31+.14*Math.sin(i*5))
      for (const s of [-1,1]) {
        const side=at(a+s*.36,r*.64,.08), fork=at(a+s*.22,r*.93,.24+.09*s)
        if (distant) {
          face(base,end,side,.84+s*.12)
          continue
        }
        const low=at(a,r*.79,-.15)
        face(base,mid,side,.74)
        face(mid,fork,side,1+s*.09)
        face(mid,end,fork,1.12)
        face(side,low,fork,.72)
        face(low,end,fork,.81)
        face(base,side,low,.63)
      }
    }
  })
}

// A fan of pleated leaves, also small enough to drift in the ground wake.
function blade() {
  return foliage(face => {
    const root=[0,0,0], mid=[0,.22,.48], tip=[0,.18,1]
    for (const s of [-1,1]) {
      const a=[s*.28,.14,.24], b=[s*.21,.16,.5], c=[s*.31,.19,.66]
      const d=[s*.16,.16,.73], e=[s*.19,.22,.92]
      face(root,mid,a,.8)
      face(a,mid,b,.91+s*.08)
      face(mid,b,c,1)
      face(mid,c,d,1.03+s*.09)
      face(mid,d,e,1.1)
      face(mid,e,tip,1.24)
      face(root,[0,.231,.49],[s*.023,.212,.44],1.5)
    }
  })
}

// Cross two ribbons along the spiral so it stays visible edge-on.
function fiddlehead() {
  return foliage(face => {
    let last
    function ring(y,z,a,w) {
      const dy=w*Math.sin(a), dz=-w*Math.cos(a)
      const next=[[w,y,z],[0,y+dy,z+dz],[-w,y,z],[0,y-dy,z-dz]]
      if (last) for (let i=0; i<2; i++) {
        const j=i+2, tone=i ? 1.06 : .77
        face(last[i],next[i],last[j],tone)
        face(last[j],next[i],next[j],tone)
      }
      last=next
    }
    ring(0,0,0,.058)
    ring(.34,-.052,0,.049)
    for (let i=0; i<4; i++) {
      const h=.32+i*.103, z=-.05+i*.014, s=i%2 ? 1 : -1
      face([0,h,z],[0,h+.12,z],[s*.14,h+.19,z+.04],.75+i*.09)
    }
    for (let i=0; i<=16; i++) {
      const a=i*.56, r=.277-.0145*i
      ring(.71+r*Math.sin(a),.277-r*Math.cos(a),a,.042-.0012*i)
    }
  })
}

// Stagger the old leaf bases in interlocking rows around the stem.
function scaleStem() {
  return foliage(face => {
    const rows=8
    const at=(i,j,extra=0)=>{
      const a=i*Math.PI/4, t=j/rows, r=.36+.13*Math.sin(Math.PI*t)+extra
      return [r*Math.sin(a), t-.5, r*Math.cos(a)]
    }
    for (let j=1; j<rows; j++) for (let i=0; i<8; i++) {
      const k=i+(j%2)*.5, tip=at(k,j+.35,.11)
      const left=at(k-.5,j), right=at(k+.5,j)
      const top=at(k,j+1), bottom=at(k,j-1)
      face(left,tip,top,1.32)
      face(top,tip,right,1.08)
      face(right,tip,bottom,.67)
      face(bottom,tip,left,.83)
      if (j===1) face(left,bottom,at(k-1,0),.72)
      if (j===rows-1) {
        face(left,top,at(k-1,rows))
        face(at(k-1,rows),top,[0,.5,0],.73)
      }
    }
  })
}

function bracts() {
  return foliage(face => {
    for (let i=0; i<9; i++) {
      const a=i*2.4
      const at=(r,h,angle=a)=>[r*Math.sin(angle),h,r*Math.cos(angle)]
      const root=[0,-.44,0], tip=at(.55,.31+.15*Math.sin(i*4))
      for (const s of [-1,1]) {
        const side=at(.4,.04,a+.43*s)
        face(root,side,tip,.94+.23*s)
      }
    }
  })
}

// Broad, stiff pinnae on a deeply folded midrib.
function quill() {
  return foliage(face => {
    const at=(t,x=0,h=0)=>[x,t*(.99-1.18*t)+h,t]
    for(let i=0; i<7; i++) {
      const t=i/7, u=(i+1)/7, width=.19*Math.sin(Math.PI*(.12+.87*t))**.7
      for (const s of [-1,1]) {
        const edge=at(t,s*.038), next=at(u,s*.038)
        const tip=at(t+.18,s*width,.045), fold=at(t+.07,s*width*.94,-.018)
        const tone=.72+.37*t+.08*s
        if (i===6) {
          face(at(t,0,.031),edge,at(1.08),tone+.2)
          face(edge,tip,at(1.08),tone)
          continue
        }
        face(at(t,0,.031),edge,at(u,0,.031),tone+.22)
        face(at(u,0,.031),edge,next,tone+.22)
        face(edge,fold,tip,tone)
        face(edge,tip,at(t+.112,s*.038),tone+.12)
      }
    }
  })
}

// The distant canopy follows the same arch as the hanging fronds.
function fanTop() {
  return foliage(face => {
    for (let i=0; i<11; i++) {
      const a=i*2.4, high=i%3===2
      const at=(r,h,angle=a)=>[r*Math.sin(angle),h,r*Math.cos(angle)]
      const mid=at(.46,high ? .42 : .22), end=at(high ? .68 : .94,high ? .21 : -.32-.09*Math.sin(i))
      for (const s of [-1,1]) {
        const edge=at(.5,high ? .32 : .12,a+s*.35)
        face([0,0,0],mid,edge,.8+.1*s)
        face(mid,end,edge,1+.1*s)
      }
    }
  })
}

function trunk() {
  const g = new CylinderGeometry(.285,.5,1,8,6).toNonIndexed()
  const p = g.attributes.position
  for (let i=0; i<p.count; i++) {
    const t=p.getY(i)+.5, ring=Math.round(t*6)
    const thickness = ring===0 ? 1.44 : ring===6 ? 1.18 : ring%2 ? .94 : 1.03
    p.setX(i,p.getX(i)*thickness+.11*Math.sin(5.8*t))
    p.setZ(i,p.getZ(i)*thickness)
  }
  g.computeVertexNormals()
  return g
}

export const plantGeometry = {
  frond: frond(true), cycad: frond(false), whorl: whorl(), bladeLeaf: blade(),
  fiddlehead: fiddlehead(), bole: trunk(),
  scaleStem: scaleStem(), bracts: bracts(), quill: quill(), fanTop: fanTop(),
  treetop: whorl(true), stem: new CylinderGeometry(.3,.54,1,5),
}

const fern = [0x378344,0x469943,0x76b541,0x95c945]
const cycad = [0x17634d,0x208452,0x4a9b44,0x96bd39]
const pine = [0x164f43,0x206448,0x30805a,0x54944a]
const TAU = 2*Math.PI

// Mature tree ferns and a stylised bennettitalean share the wind and
// collision geometry of their fern and cycad neighbours, with sturdy stems.
function giantPlant(o,kind,r) {
  const {x,z}=o, y=o.y || 0, fan=kind==='fern'
  const crown=fan ? 9+3*r() : 3.6+1.7*r()
  const radius=fan ? 10+3*r() : 7+2.5*r()
  const yaw=r()*TAU, width=fan ? 1.45+.42*r() : 2.1+.58*r()
  const colors=fan ? [0x206044,0x379042,0x65b43b,0xa1cd47] : [0x13554e,0x167865,0x38a269,0x82c84b]
  o.species=kind
  o.variety=fan ? 'fern' : 'bennettite'
  o.color=colors[1]
  o.w=o.d=width
  o.h=crown+radius*(fan ? .59 : .55)
  o.parts=[['scaleStem',x,y+crown*.48,z,width,crown*1.04,width,fan ? 0x76412c : 0x94502c,yaw]]
  if (fan) {
    for (let i=0; i<3; i++) {
      const size=radius*(.66-.085*i)
      o.parts.push(['fiddlehead',x,y+crown,z,size,size,size,i ? 0xb6d841 : 0xe0cf46,yaw+i*2.1,.055+i*.2])
    }
  } else {
    // Ochre cones with a collar of red bracts just below the crown.
    for (let i=0; i<5; i++) {
      const a=yaw+i*2.4, h=y+crown*(.5+.084*i)
      const cone=(type,reach,lift,w,l,color)=>o.parts.push([type,
        x+width*reach*Math.sin(a),h+lift,z+width*reach*Math.cos(a),w,l,w,color,a,.83])
      cone('bracts',.57,0,1.47,1.28,0xde3c15)
      cone('stone',.66,.23,.73,1.15,0xffac29)
    }
  }
  // Stagger the hanging skirt, spreading middle tier and upright new leaves.
  const pitches=fan ? [.31,-.06,-.68] : [.14,-.31,-.91]
  for (let i=0; i<16; i++) {
    const tier=i<6 ? 0 : i<12 ? 1 : 2
    const length=radius*(.88+.16*r())*(tier===2 ? .7 : 1)
    const pitch=pitches[tier]+.14*(r()-.5)
    const leaf=fan ? 'frond' : tier===2 ? 'cycad' : 'quill'
    o.parts.push([leaf,x,y+crown,z,length*1.19,length,length,
      colors[tier+(r()>.52 ? 1 : 0)],yaw+i*2.4,pitch])
  }
  o.distant=['fanTop',x,y+crown,z,radius,radius,radius,colors[2],yaw]
}

function grow(o,kind,r) {
  const {x,z} = o, y = o.y || 0
  const tall=kind==='araucaria', fan=kind==='fern', wet=kind==='raft'
  const unfurling=o.soft && !wet && hash(x,z,97)<.38
  o.variety = unfurling ? 'fiddlehead' : kind
  const palette = tall ? pine : fan || unfurling ? fern : cycad
  const crown = tall ? 17+11*r() : fan ? 5.3+6.4*r() : wet ? .12 : o.soft ? .16+.29*r() : 1.15+1.85*r()
  const radius = tall ? 5.6+3.6*r() : fan ? 4.3+3.7*r() : wet ? 1.8+1.56*r() : o.soft ? 2.3+1.85*r() : 2.5+2.3*r()
  const girth = tall ? 1.45+.72*r() : fan ? .78+.45*r() : .98+.57*r()
  const yaw = r()*TAU
  o.species = kind
  o.color = palette[1]
  o.h = crown+(tall ? 1.2 : wet ? .62 : unfurling ? radius*1.14 : radius*.46)
  o.w = o.d = wet ? radius : girth
  o.parts = []
  const add = (type,H,w,h,d,color,angle=0,tilt=0) => o.parts.push([type,x,y+H,z,w,h,d,color,angle,tilt])
  if (!wet) {
    const bark = tall ? 0x603f33 : 0x69412b
    const stem=o.soft ? 'stem' : fan || tall ? 'bole' : 'scaleStem'
    add(stem,crown*.48,girth,crown*1.04,girth,bark,yaw)
    if (!tall) {
      if (fan || unfurling) for (let i=0; i<2; i++) {
        const size=fan ? (i ? 1.75 : 2.58) : radius*(i ? .86 : 1.22)
        add('fiddlehead',crown,size,size,size,i ? 0x87c43a : 0xc5db43,yaw+2.35*i,i ? .44 : .12)
      }
      else if (!o.soft) add('peak',crown+.56,.77,1.5,.77,0xe48528,yaw)
    }
  }
  if (tall) {
    for (let i=0; i<6; i++) {
      const span = radius*[.62,.82,.95,1,.88,.54][i]*(.85+.24*r())
      add('whorl',crown*(.51+i*.096+r()*.025),span,3.2+1.6*r(),span,palette[Math.floor(i*.65)],yaw+i*2.4,r()*.23-.12)
    }
  } else {
    const n=wet ? 7 : fan ? 11 : o.soft ? 7 : 12
    for (let i=0; i<n; i++) {
      const length=radius*(.74+r()*.32)*(i%3===2 ? .72 : 1)
      const pitch = wet ? (i%3===2 ? -.21 : .08+.08*r()) : (i%3===2 ? -.56 : (o.soft ? -.04 : -.08)+.32*r())
      add(wet ? 'bladeLeaf' : fan ? 'frond' : unfurling ? 'quill' : 'cycad',crown,
        length,length*(wet ? .72 : 1),length,palette[(i%3)+(r()>.54 ? 1 : 0)],yaw+i*2.4+r()*.23,pitch)
    }
  }
  // Keep the broad outline visible across open water at a low triangle cost.
  o.distant = fan ? ['fanTop',x,y+crown,z,radius,radius,radius,palette[2],yaw]
    : ['treetop',x,y+crown*.92,z,radius,2.4,radius,palette[2],yaw]
}

// Reuse the exact forest/valley positions, including their terrain and
// shoreline tests. An independent seed keeps the animal paths unchanged.
export function primeval(tile) {
  if (tile.kind==='sea') return
  for (const o of tile.objects) if (o.type==='tree') {
    const r = random(o.x*133,o.z*227), choice=r()
    const kind=choice<.24 ? 'araucaria' : choice<.68 ? 'fern' : 'cycad'
    if (kind!=='araucaria' && hash(o.x,o.z,67)<.38) giantPlant(o,kind,r)
    else grow(o,kind,r)
  }
  const r = random(tile.i-603,tile.j+383)
  const {land,grid} = tile
  const growth=[]
  // Small understorey plants and floating rosettes have no collision box.
  // Keep their wind state separate from the solid objects in the channel.
  for (let i=0; i<(land?.inland ? 46 : 30); i++) {
    const x=tile.x+(r()-.5)*90, z=tile.z+(r()-.5)*90
    const dist=shoreDistance(grid,x,z), wet=dist>2 && land?.inland
    const y = elevation(land,x,z)
    if (!wet && (dist>-4 || y>26)) continue
    const o = {tile,type:'tree',x,z,y,soft:true}
    grow(o,wet ? 'raft' : 'cycad',r)
    // Retain full patches in sheltered forest, leave the exposed shoreline
    // open. Thin after modelling so wet rosettes keep their original sites.
    const cover = tile.kind === 'forest' ? .7 : tile.kind === 'ridge' ? .46 : .25
    if (wet || hash(Math.floor(x/18),Math.floor(z/18),108) < cover) growth.push(o)
  }
  tile.growth = growth
  tile.vegetation = tile.objects.concat(growth)
}

// Release complete outer fronds from their current bent attachment point.
// Removed parts cannot be emitted again when the main stem breaks.
export function shedFronds(wave,o,nx,nz,dx,dz,speed,lean,reduced) {
  if (o.pruned) return
  const r = random(o.x*61,o.z*113), y=o.y || 0
  const tilt = Math.hypot(lean?.x || 0,lean?.z || 0)
  const shift = tilt ? Math.sin(tilt)/tilt : 0
  const woody = o.species==='araucaria', wet=o.species==='raft'
  const take = reduced || woody ? 1 : wet ? 4 : 3
  const removed = new Set()
  const force = (.76+.51*clamp(speed/115))*(reduced ? .52 : 1)
  for (const a of o.parts) {
    if (!['frond','cycad','quill','whorl','bladeLeaf'].includes(a[0])) continue
    const h = a[2]-y, kick=(4+10*r())*force, carry=Math.min(43,speed*(.18+.24*r()))
    const piece = wave.chip(o.x+h*shift*(lean?.x || 0),y+h*Math.cos(tilt),o.z+h*shift*(lean?.z || 0),
      nx*kick+dx*carry, (wet ? 6+10*r() : woody ? -3 : 7*r()-2)*force,nz*kick+dz*carry,
      a[4],a[5],a[6],a[7],r,y,a[0],true,!woody)
    piece.yaw = a[8]
    piece.turn = (r()<.5 ? -1 : 1)*(woody ? 2.1 : wet ? 2+3*r() : 3+5*r())*force
    piece.gravity = woody ? 39 : 22
    removed.add(a)
    if (removed.size===take) break
  }
  o.pruned = true
  o.parts = o.parts.filter(a=>!removed.has(a))
}

// Trees keep a splintered root. A top-heavy conifer rotates outward
// about the break before translating, unlike the short, loose rosettes.
export function fellPlant(wave,o,nx,nz,dx,dz,speed,lean,reduced) {
  shedFronds(wave,o,nx,nz,dx,dz,speed,lean,reduced)
  const r = random(o.x*79,o.z*19), y = o.y || 0
  const tall = o.species==='araucaria', wet=o.species==='raft'
  const force=(.77+.46*clamp(speed/125))*(reduced ? .55 : 1)
  if (wet) {
    o.hit=true
    o.damage=3
    wave.record?.(o)
    return
  }
  const carry = Math.min(tall ? 12 : 33,speed*(tall ? .14 : .32))
  const body = wave.detach(o,nx,nz,dx,dz,carry,lean,reduced)
  body.spin = (tall ? 2.25 : 3.5+r())*force
  body.vy = (tall ? 2.5 : 7+4*r())*force
  body.vx = nx*(tall ? 6 : 13)*force+dx*carry
  body.vz = nz*(tall ? 6 : 13)*force+dz*carry
  if (tall) {
    body.pivotHeight = 1.15
    body.shift = body.pivotHeight*Math.sin(body.tilt)
    body.drop = body.pivotHeight*(Math.cos(body.tilt)-1)
  }
  for (let i=0; i<(reduced ? 3 : tall ? 24 : 14); i++) {
    const leaf=i%3===0, kick=(5+r()*15)*force, drift=Math.min(45,speed*(.14+.31*r()))
    const size = leaf ? .55+r()*.96 : .21+r()*(tall ? .74 : .42)
    if (leaf) wave.chip(o.x,y+1+r()*Math.min(o.h,6),o.z,
      nx*kick+dx*drift,5+r()*9,nz*kick+dz*drift,size,size,size*1.73,
      fern[i%4],r,y,'bladeLeaf',false,true)
    else wave.fragment(o.x,y+.35+r()*1.6,o.z,nx*kick+dx*drift,3+r()*14,nz*kick+dz*drift,
      size,'wood',o.color,i,r,y)
  }
}

export function drawRoot(b,o) {
  if (o.species==='raft') return
  const y=o.y || 0, h=o.species==='araucaria' ? 1.12 : .52
  b.put('bole',o.x,y+h*.46,o.z,o.w*1.18,h,o.w*1.18,0x603927)
  b.put('rock',o.x,y+h,o.z,o.w*.8,.17,o.w*.8,0xe3a25e)
  for (let i=0; i<3; i++) {
    const a=i*2.1
    b.put('peak',o.x+Math.sin(a)*o.w*.23,y+h*1.1,o.z+Math.cos(a)*o.w*.23,
      .18,h*(.42+.19*i),.19,0xb3733e,a,.31)
  }
}

// Contact with the short fronds never blocks the route. A brush through
// the outer leaves strips them, while a run through the root lifts it.
export function brushCycads(world,tile,p,dx,dz,ds,reduced) {
  let uprooted = 0
  for(const o of tile.growth??[]){
    if(o.hit || o.species!=='cycad' || p.y>o.y+o.h || p.y+1.65<o.y)continue
    const x=o.x-p.x,z=o.z-p.z,along=clamp(dx*x+dz*z,0,ds)
    const gap=Math.hypot(x-dx*along,z-dz*along)
    if(gap>o.w+.48)continue
    const side=Math.sign(z*dx-x*dz)||1,lean=world.treeWind.active.get(o)
    if(gap<=o.w*.5+.3) {
      fellPlant(world.pressure,o,-dz*side,dx*side,dx,dz,p.v,lean,reduced)
      uprooted++
    } else if(!o.pruned)
      shedFronds(world.pressure,o,-dz*side,dx*side,dx,dz,p.v,lean,reduced)
    else continue
    world.dirty=true
  }
  return uprooted
}

// Stems under the floating rosette flex rather than stopping the runner.
// Peel the remaining blades to either side of the actual line of travel.
export function partRafts(world,tile,p,dx,dz,ds,reduced){
  if(p.y>1 || p.air>1)return
  for(const o of tile.growth??[]){
    if(o.hit || o.species!=='raft')continue
    const x=o.x-p.x,z=o.z-p.z,t=clamp(x*dx+z*dz,0,ds)
    if(Math.hypot(x-dx*t,z-dz*t)>o.w*.72+.3)continue
    const wave=world.pressure,r=random(o.x*43,o.z*39)
    const power=(reduced?.48:1)*(.55+.45*clamp(p.v/42))
    for(const [,X,Y,Z,w,h,d,color,yaw] of o.parts){
      const side=Math.sign(dx*Math.cos(yaw)-dz*Math.sin(yaw))||1
      const kick=side*power*(5+r()*7)
      const leaf=wave.chip(X,Y,Z,dx*6*power-dz*kick,power*(5+r()*6),dz*6*power+dx*kick,
        w,h,d,color,r,0,'bladeLeaf',true,true)
      leaf.yaw=yaw
      leaf.turn=side*power*(1+r()*3)
      leaf.life=1.25
    }
    impactSplash(wave,world,p.x+t*dx,p.z+t*dz,Math.atan2(dx,dz),'tail',.23*power,reduced,r)
    o.hit=world.dirty=true
    o.damage=3
    wave.record?.(o)
  }
}
