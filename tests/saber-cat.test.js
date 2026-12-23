import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Vector3, Triangle } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { pace } from '../src/rules.js'
import { elevation, shoreDistance } from '../src/terrain.js'
import { directKmh, landLiftMach } from '../src/impact-speed.js'
import { landAnimalHit as saberHit } from '../src/animal-contact.js'
import { drawSaber, saberGeometry } from '../src/saber-model.js'
import { saberBounds, stalk } from '../src/saber-cat.js'

const find=t=>t.movers.find(o=>o.type==='saberCat')
function habitat(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={x:-86.77,y:0,z:-3.95,age:3,yaw:0,v:43,game:87,peak:0,fall:0,air:0,shake:0}
  world.refresh(p,3)
  const o=find(world.at(p.x,p.z)),wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function cross(kmh){
    Object.assign(p,{x:o.x+5,y:o.y,z:o.z-.12,yaw:-Math.PI/2,blocked:false,air:0})
    return move(-1,0,9,kmh)
  }
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,3).v,x:o.x-5,z:o.z+16})
    wave.update(world,p,1/60,1,reduced)
  }
  function tick(n=1){
    for(let i=0;i<n;i++){
      world.moveTraffic(p,wave.time)
      wave.update(world,p,1/120,0,reduced)
    }
  }
  return {o,p,wave,world,cross,pass,tick,counts:tally.counts}
}
function pose(o){
  const parts=[]
  const batch={put(type,x,y,z,w,h,d,color,yaw=0,rx=0){
    if(this.transform)parts.push({type,pos:new Vector3(x,y,z).applyMatrix4(this.transform),rx})
  }}
  drawSaber(batch,o,true)
  assert.equal(batch.transform,null)
  return parts
}
const paws=o=>pose(o).filter(v=>v.type==='saberPaw').map(v=>v.pos)

test('The two flattened canines bend back below the jaw and the model has no degenerate facets',()=>{
  for(const shape of Object.values(saberGeometry)){
    const {position,pelt}=shape.attributes
    assert.equal(position.count,pelt.count)
    for(let i=0;i<position.count;i+=3){
      const vs=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...vs).getArea()>.00001)
    }
  }
  const {position}=saberGeometry.saberFangs.attributes
  for(const side of [-1,1]){
    const vs=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i))
      .filter(v=>v.x*side>0)
    assert(vs.every(v=>Math.abs(v.x)>.17))
    assert(vs.some(v=>v.y>-.2 && v.z<-.64))
    assert(vs.some(v=>v.y<-.95 && v.z>-.62))
  }
})

test('Solitary cats occupy clear snow beyond the glacier, tree and herd footprints',()=>{
  let n=0,quiet=0
  for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){
    const tile=generate(i,j,3),o=find(tile)
    if(!o)continue
    n++
    assert.equal(destructionKind(o),'saberCat')
    assert.equal(tile.movers.filter(a=>a.type===o.type).length,1)
    if(!tile.movers.some(a=>a.type==='animal'))quiet++
    const r=4.2*o.size
    assert(shoreDistance(tile.grid,o.x,o.z)<=-r)
    assert(tile.objects.every(a=>Math.hypot(a.x-o.x,a.z-o.z)>=r+.65*a.w))
    assert(tile.movers.every(a=>a===o || Math.hypot(a.x-o.x,a.z-o.z)>=(a.size?7*a.size+6:8)))
    for(const {bounds:{min,max}} of tile.peaks)
      assert(o.x<=min.x-r || o.x>=max.x+r || o.z<=min.z-r || o.z>=max.z+r)
    const copy=find(generate(i,j,3))
    assert.deepEqual([copy.x,copy.z,copy.size,copy.yaw],[o.x,o.z,o.size,o.yaw])
  }
  assert(n>60 && quiet>n*.55)
  for(const age of [0,1,2,4,5,6])assert(!find(generate(-1,0,age)))
})

test('Stance remains planted, the other paws swing, and a nearby runner draws the gaze',()=>{
  const {o}=habitat()
  Object.assign(o,{phase:1,stride:.11,path:0,clock:0})
  const before=paws(o)
  stalk(o,.04)
  const after=paws(o)
  assert.equal(before.length,4)
  assert(after.some((a,i)=>a.distanceTo(before[i])<1e-7))
  assert(after.some((a,i)=>a.distanceTo(before[i])>.05 && a.y>.01))
  for(let i=1;i<=45;i++)stalk(o,.04+i/30,{x:o.x+3,z:o.z-2})
  assert(o.look<-.65 && o.walk<.001)
  const hill=find(generate(-1,-6,3))
  hill.walk=0
  for(const v of paws(hill))assert(Math.abs(v.y-elevation(hill.tile.land,v.x,v.z))<1e-5)
})

test('Swept contact follows the turned face and leaves space above the brow and beside the torso',()=>{
  const {o}=habitat()
  Object.assign(o,{yaw:0,size:1,phase:0,stride:.1})
  saberBounds(o)
  const from=(x,y)=>saberHit(o,{x:o.x+x,y,z:o.z-5},0,1,10)
  assert(from(0,0)>2 && from(0,0)<2.2)
  assert.equal(from(1.18,0),null)
  assert.equal(from(0,2.3),null)
  assert(from(.35,2.3)>2.8)
  o.look=.8
  assert(from(-1.18,0)<3 && from(-1.18,0)>2)
  assert.equal(from(1.18,0),null)
})

test('Direct contact flinches below the speed limit, then releases the same cat only once',()=>{
  const {o,cross,tick,counts,p}=habitat()
  const cutoff=directKmh(o)
  assert.equal(cutoff,Math.round(330*Math.sqrt(o.size)))
  assert(!cross(cutoff-1) && p.blocked && o.alert && !o.hit)
  assert(!counts().saberCat)
  assert(cross(cutoff) && o.flight.direct && !o.alert)
  assert.equal(counts().saberCat,1)
  tick(200)
  assert(!o.hit && !o.flight)
  assert(cross(cutoff) && o.flight.direct)
  assert.equal(counts().saberCat,1)
})

test('The wake opens the jaw before lift. The body rights itself and the paws extend before landing',()=>{
  const heights=[]
  for(const reduced of [false,true]){
    const {o,wave,pass,tick,counts}=habitat(reduced)
    assert.equal(landLiftMach(o),1.32*Math.sqrt(o.size))
    pass(1.099)
    assert(!o.alert)
    pass(1.1)
    tick(22)
    assert(o.alert && pose(o).find(v=>v.type==='saberJaw').rx<-.14)
    pass(landLiftMach(o)-.001)
    assert(!o.flight && !counts().saberCat)
    pass(landLiftMach(o))
    assert(o.flight && !o.flight.direct && !o.alert)
    let height=0,tuck=0
    for(let i=0;i<180 && !o.flight.landed;i++){
      tick()
      tuck=Math.max(tuck,o.flight.tuck)
      height=Math.max(height,o.y-o.flight.ground)
    }
    assert(o.flight.landed && tuck>.7 && o.flight.tuck<.01)
    assert(Math.abs(o.flight.pitch)+Math.abs(o.flight.roll)<.02)
    assert(o.tile.peaks.every(a=>!a.bounds.containsPoint(new Vector3(o.x,o.y+1,o.z))))
    heights.push(height)
    tick(90)
    assert(!o.hit && !wave.animals.has(o) && counts().saberCat===1)
  }
  assert(heights[1]<heights[0])
})

test('A radial start reaches the moving cat and its airborne model is drawn exactly once',()=>{
  const {o,p,wave,world}=habitat()
  Object.assign(p,{x:o.x+12,z:o.z,game:364,v:pace(364,3).v})
  wave.pushOff(world,p,p,23,1)
  wave.update(world,p,.01,0,false)
  assert(!o.hit)
  wave.update(world,p,.23,0,false)
  assert(o.flight && o.flight.nx<0)
  world.draw(p,wave.time)
  assert.equal(world.traffic.types.saberHead.count,1)
  assert.equal(world.traffic.types.saberPaw.count,4)
})
