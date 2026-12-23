import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Euler, Vector3, Triangle } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally } from '../src/destruction.js'
import { pace } from '../src/rules.js'
import { elevation, faultDistance, GRAVITY } from '../src/terrain.js'
import { crystalGeometry, crystalHit, crystalPiece, crystalDistance, breakCluster } from '../src/crystal-cluster.js'

function sample(reduced=false){
  const p={x:11.67,y:0,z:-214.81,age:6,yaw:0,v:40,game:68,peak:0,fall:0,air:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,6)
  const o=world.at(p.x,p.z).cluster,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  function cross(u,kmh,y=0){
    Object.assign(p,{x:o.x+o.s*(u*c+9*sn),z:o.z+o.s*(9*c-u*sn),y,air:y,peak:0,fall:0,blocked:false})
    return move(-sn,-c,18*o.s,kmh)
  }
  const pieces=()=>wave.fragments.filter(b=>b.life>0 && crystalPiece(b.type))
  return {o,wave,world,p,cross,pieces,counts:tally.counts}
}

test('Both cleavage planes meet exactly and three closed pieces preserve the volume of a blade',()=>{
  const seams=new Map()
  let total=0
  for(const [name,shape] of Object.entries(crystalGeometry)){
    if(name==='crystalFleck')continue
    const {position,crystalPoint}=shape.attributes,edges=new Map()
    let volume=0
    for(let i=0;i<position.count;i+=3){
      const [a,b,c]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(a,b,c).getArea()>.0001)
      const row=[a,b,c]
      for(let j=0;j<3;j++){
        const edge=row[j].toArray()+'|'+row[(j+1)%3].toArray()
        edges.set(edge,(edges.get(edge)??0)+1)
        if(crystalPoint.getW(i+j)){
          const v=new Vector3().fromBufferAttribute(crystalPoint,i+j).toArray().join()
          if(!seams.has(v))seams.set(v,new Set())
          seams.get(v).add(name)
        }
      }
      volume+=a.dot(b.cross(c))/6
    }
    for(const [edge,n] of edges){
      assert.equal(n,1)
      assert.equal(edges.get(edge.split('|').reverse().join('|')),1)
    }
    assert(volume>0)
    total+=name==='crystalBlade'?-volume:volume
  }
  assert(Math.abs(total)<1e-6)
  assert.equal(seams.size,16)
  for(const names of seams.values())assert.equal(names.size,2)
})

test('The nine blades stay buried on cool ground and leave a two-way passage',()=>{
  assert.deepEqual(generate(0,-2,6).cluster.parts,generate(0,-2,6).cluster.parts)
  for(let age=0;age<6;age++)assert(!generate(0,-2,age).cluster)
  const pos=crystalGeometry.crystalBlade.attributes.position
  let count=0
  for(let i=-15;i<=15;i++)for(let j=-15;j<=15;j++){
    const t=generate(i,j,6),o=t.cluster
    if(!o)continue
    count++
    assert(o.parts.length===9 && t.objects.includes(o) && faultDistance(o.x,o.z)>=.45)
    assert(!t.objects.some(a=>a!==o && Math.hypot(a.x-o.x,a.z-o.z)<a.w*.75+8*o.s))
    assert(!t.columns.some(a=>Math.hypot(a.x-o.x,a.z-o.z)<a.w*.59+8*o.s))
    for(const [,x,y,z,w,h,d,,yaw,pitch,roll] of o.parts){
      const rotation=new Euler(pitch,yaw,roll,'YXZ')
      for(let k=0;k<pos.count;k++){
        if(pos.getY(k)>0)continue
        const v=new Vector3().fromBufferAttribute(pos,k).multiply(new Vector3(w,h,d)).applyEuler(rotation)
        assert(y+v.y<elevation(t.land,x+v.x,z+v.z))
      }
    }
    const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
    for(const side of [-1,1]){
      const p={x:o.x+7*sn*side,y:o.y,z:o.z+7*c*side}
      assert(!crystalHit(o,p,-sn*side,-c*side,14))
    }
  }
  assert(count>60)
})

test('The gap, outermost edge and space above the crown have distinct swept contacts',()=>{
  const {o,p,cross,counts,pieces}=sample()
  const edge=o.parts[1]
  assert(cross(0,40))
  assert(cross(-2,1200,o.h+1))
  assert(!cross(-5.5,219) && p.blocked)
  assert.equal(o.parts.length,9)
  assert(cross(-5.5,220))
  assert(!o.parts.includes(edge) && o.parts.length===8)
  assert.equal(pieces().length,3)
  assert(cross(-5.5,1100))
  assert(!o.hit && !counts().crystalCluster)
})

test('Below 440 the outer blade detaches alone, and below 770 the far fan survives',()=>{
  for(const kmh of [439.99,440,769.99]){
    const {o,cross,counts}=sample()
    assert(cross(-5.5,kmh))
    assert.equal(o.parts.length,kmh<440?8:4)
    assert(!o.hit&&!counts().crystalCluster)
  }
})

test('A fast stride propagates along one fan and a stronger blow clears both, counted once',()=>{
  const {o,cross,counts,pieces,wave}=sample()
  const left=o.parts.slice(0,5)
  assert(cross(2.28,440))
  assert.deepEqual(o.parts,left)
  assert.equal(pieces().length,12)
  assert(!counts().crystalCluster)
  assert(cross(-2,770))
  assert(o.hit && !o.parts.length && counts().crystalCluster===1)
  assert.equal(pieces().length,27)
  assert(!breakCluster(wave,o,1,0,false,3))
  const full=sample()
  assert(full.cross(2.28,770))
  assert(full.o.hit && full.pieces().length===27 && full.counts().crystalCluster===1)
})

test('The assembled fragments initially coincide with their blade and separate from crown to foot',()=>{
  const {o,wave,pieces,world,p}=sample()
  const blade=o.parts[0],[,x,y,z,w,h,d,,yaw,pitch,roll]=blade
  assert(breakCluster(wave,o,0,-1,false,1,blade))
  const [base,heart,crown]=pieces()
  assert(crown.delay<heart.delay && heart.delay<base.delay)
  const scale=new Vector3(w,h,d),rotation=new Euler(pitch,yaw,roll,'YXZ')
  for(const b of pieces()){
    assert.equal(b.spin,0)
    assert.equal(b.gravity,GRAVITY)
    const {position,crystalPoint}=crystalGeometry[b.type].attributes
    for(let i=0;i<position.count;i++){
      const v=new Vector3().fromBufferAttribute(position,i).multiply(scale).applyEuler(rotation)
      const u=new Vector3().fromBufferAttribute(crystalPoint,i).multiply(scale).applyEuler(rotation)
      assert(v.add(b).distanceTo(u.add(new Vector3(x,y,z)))<1e-5)
    }
  }
  wave.update(world,p,(heart.delay+crown.delay)/2,0,false)
  assert(crown.spin && !heart.spin && !base.spin)
  world.draw(p,wave.time)
  assert(world.traffic.types.crystalFoot.count && world.traffic.types.crystalCrown.count)
})

test('Passing pressure removes the windward fan at Mach 1.65 and clears the other at 3.85',()=>{
  const {o,wave,world,p,counts}=sample()
  Object.assign(p,{x:o.x-6,z:o.z+12})
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,6).v})
    wave.update(world,p,1/60,1,false)
  }
  pass(1.649)
  assert.equal(o.parts.length,9)
  pass(1.65)
  assert(o.parts.length===4 && o.parts.every(a=>a[1]>o.x))
  pass(3.849)
  assert(!counts().crystalCluster)
  pass(3.85)
  assert(o.hit && counts().crystalCluster===1)
})

test('A radial pulse clips a single inclined facet at its limit and never crosses the gap for free',()=>{
  for(const [offset,remaining] of [[30,9],[29,8],[25,4],[12,0]]){
    const {o,wave,world,p,counts}=sample()
    Object.assign(p,{x:o.x-offset,z:o.z,game:364,v:pace(364,6).v})
    const outside=o.parts.filter(part=>crystalDistance(part,p)>23)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false)
    assert.equal(o.parts.length,9)
    wave.update(world,p,.23,0,false)
    assert.equal(o.parts.length,remaining)
    assert.deepEqual(o.parts,outside)
    assert.equal(counts().crystalCluster??0,remaining?0:1)
  }
})

test('Rotating blocks splinter on terrain and reduced motion keeps the score with fewer flecks',()=>{
  const flecks=[]
  for(const reduced of [false,true]){
    const {p,wave,world,pieces,counts,cross}=sample(reduced)
    assert(cross(-2,770))
    let most=0
    for(let i=0;i<115;i++){
      wave.update(world,p,1/60,0,reduced)
      most=Math.max(most,wave.chips.filter(b=>b.life>0 && b.type==='crystalFleck').length)
    }
    assert(most>0 && !pieces().length)
    assert.equal(counts().crystalCluster,1)
    flecks.push(most)
    world.refresh(p,5)
    assert(!wave.fragments.some(b=>b.life>0 && crystalGeometry[b.type]))
  }
  assert(flecks[0]>flecks[1])
})
