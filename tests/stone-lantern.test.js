import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3, Matrix4 } from 'three'
import { World, generate } from '../src/world.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { directKmh } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'
import { lanternContact, lanternDistance, strikeLantern } from '../src/stone-lantern.js'
import { lid, chamber, base, all, lanternParts, lanternGeometry,
  drawLantern, drawLanternEffects } from '../src/lantern-model.js'

function setup(){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:2,x:0,y:0,z:0,yaw:0,v:25,game:34,peak:0,air:0,fall:0,shake:0}
  world.refresh(p,2)
  const o=world.at(0,0).stoneLantern,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,false)
  function run(kmh,x=0,y=0){
    Object.assign(p,{x:o.x+x,z:o.z+3,y,blocked:false,air:y,fall:0})
    return move(0,-1,5,kmh)
  }
  function pass(mach,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,2).v,x:o.x+5,z:o.z+8,y,air:y,yaw:0})
    wave.update(world,p,1/60,1,false)
  }
  return {world,o,p,wave,run,pass,counts:tally.counts}
}
function pose(o,t){
  const parts=[]
  const b={opacity:.71,transform:null,put(type,x,y,z,w,h,d,color){
    if(type==='sandShadow'||type==='cinder')return
    assert(this.transform.elements.every(Number.isFinite))
    const m=this.transform.clone().multiply(new Matrix4().makeTranslation(x,y,z))
    parts.push({type,m,color})
  }}
  drawLantern(b,o)
  assert.equal(b.transform,null)
  if(o.bursts)drawLanternEffects(b,o,t)
  assert.equal(b.transform,null)
  assert.equal(b.opacity,.71)
  return parts
}

test('Lanterns occupy a pagoda corner off both roads and clear the full pedestrian paths',()=>{
  let n=0
  const seen=new Set()
  for(let i=-20;i<=20;i++)for(let j=-20;j<=20;j++){
    const t=generate(i,j,2),o=t.stoneLantern
    assert.equal(t.objects.filter(a=>a.type==='stoneLantern').length,o?1:0)
    if(!o)continue
    assert.equal(t.kind,'city')
    assert.equal(destructionKind(o),'stoneLantern')
    assert.equal(directKmh(o),360)
    assert(Math.abs(o.x-t.x)>10.275+o.w/2&&Math.abs(o.z-t.z)>10.275+o.d/2)
    assert(t.objects.some(a=>a.type==='tower'&&a.landmark&&
      (a.x-t.x)*(o.x-t.x)>0&&(a.z-t.z)*(o.z-t.z)>0))
    for(const a of t.objects)if(a!==o)
      assert(Math.abs(a.x-o.x)>(a.w+o.w)/2||Math.abs(a.z-o.z)>(a.d+o.d)/2)
    for(const a of t.movers)if(a.type==='person')
      assert(Math.abs(a.x-o.x)>(a.w+o.w)/2||Math.abs(a.origin-o.z)>2+(a.d+o.d)/2)
    seen.add([Math.sign(o.x-t.x),Math.sign(o.z-t.z)].join())
    n++
  }
  assert(n>100&&seen.size===4)
  for(const age of [0,1,3,4,5,6])assert(!generate(0,0,age).stoneLantern)
})

test('The six lit windows, petals, curved cap and finial have finite faces inside their collision bounds',()=>{
  const o=generate(0,0,2).stoneLantern
  for(const p of lanternParts){
    const {position,pelt,normal}=lanternGeometry[p.type].attributes
    assert.equal(position.count,pelt.count)
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3){
      const vs=[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))
      assert(new Triangle(...vs).getArea()>1e-8,p.type)
      for(const v of vs){
        assert(Math.abs(v.x)<=o.w/2&&Math.abs(v.z)<=o.d/2)
        assert(v.y+p.y>=-1e-6&&v.y+p.y<=o.h+1e-6)
      }
    }
  }
  assert.equal(pose(o,0).length,7)
  assert.equal(pose(o,0).find(a=>a.type==='lanternPane').color,0xffffff)
})

test('Raised tips let a low graze through. A higher graze releases the cap and leaves the lamp lit',()=>{
  const {o,run,counts}=setup()
  const contact=y=>lanternContact(o,{x:o.x+1.2,z:o.z+3,y},0,-5)
  assert(!contact(0)&&contact(.25).group===lid)
  assert(!contact(o.h+.06))
  assert(!lanternContact(o,{x:o.x,z:o.z,y:0},0,5))
  assert(run(5,1.2))
  assert(!run(134.999,.97)&&!o.stripped)
  assert(run(135,.97)&&o.lit)
  assert(o.stripped===lid&&o.h<1.67)
  assert(run(5,.97)&&!run(5))
  assert(!counts().stoneLantern)
  assert.equal(pose(o,3).length,5)
})

test('A single long step sheds the resting courses in order and stops at the next solid surface',()=>{
  const {o,p,run,wave,counts,world}=setup()
  assert(!run(219.999))
  assert.equal(o.stripped,lid)
  const z=p.z
  const before=pose(o,.32).find(a=>a.type==='lanternCrown')
  wave.time=.32
  assert(!run(220)&&p.z<z-.07)
  assert(!o.lit&&!o.hit&&o.stripped===(lid|chamber))
  assert(o.h<.87&&run(5,0,1))
  assert.deepEqual(pose(o,.32).find(a=>a.type==='lanternCrown'),before)
  assert(!run(359.999)&&!counts().stoneLantern)
  assert(run(360)&&o.hit&&o.stripped===all)
  assert.deepEqual(o.bursts.map(b=>b.mask),[lid,chamber,base])
  assert(!strikeLantern(world,o,base,1,0,false))
  assert(run(5)&&counts().stoneLantern===1)
  assert(!pose(o,2.51).length)
})

test('A narrow side swipe catches the lotus tray without touching the plinth',()=>{
  const {o,run,counts}=setup()
  assert(run(220,.795)&&!o.hit&&!o.lit)
  assert.equal(o.stripped,lid|chamber)
  assert.equal(pose(o,2.5).length,2)
  assert(run(5,.795)&&!run(5))
  assert(!counts().stoneLantern)
})

test('The pressure front first snuffs the light without moving stone, then strips the cap, then topples the base',()=>{
  const {o,pass,counts}=setup()
  pass(1.099)
  pass(4,11)
  assert(o.lit&&!o.stripped)
  pass(1.1)
  pass(1.649)
  assert(!o.lit&&!o.stripped)
  assert.notEqual(pose(o,1).find(a=>a.type==='lanternPane').color,0xffffff)
  pass(1.65)
  pass(2.749)
  assert.equal(o.stripped,lid)
  assert(!counts().stoneLantern)
  pass(2.75)
  pass(4)
  assert.equal(o.bursts.filter(b=>b.snuff).length,1)
  assert(o.hit&&counts().stoneLantern===1)
})

test('The cage carries its dark panes throughout the tumble. Reduced motion shortens travel',()=>{
  const spread=[]
  for(const reduced of [true,false]){
    const {o,world}=setup()
    const start=pose(o,0)
    strikeLantern(world,o,base,1,0,reduced)
    for(const {type,m} of pose(o,0)){
      const original=start.find(a=>a.type===type).m
      assert(original.elements.every((v,i)=>Math.abs(m.elements[i]-v)<1e-6),type)
    }
    for(const t of [.22,.58,1.14,1.55]){
      const parts=pose(o,t)
      const at=type=>new Vector3().setFromMatrixPosition(parts.find(a=>a.type===type).m)
      assert(at('lanternFrame').distanceTo(at('lanternPane'))<.001)
      for(const {type,m} of parts){
        const pos=lanternGeometry[type].attributes.position
        for(let i=0;i<pos.count;i++)
          assert(new Vector3().fromBufferAttribute(pos,i).applyMatrix4(m).y>=-1e-6,type)
      }
      if(t===1.55)spread.push(at('lanternCrown').x-o.x)
    }
  }
  assert(spread[0]<.65*spread[1])
})

test('An elevated launch pulse measures the remaining lamp after its roof has flown off',()=>{
  const {o,wave,p,world,counts}=setup()
  Object.assign(p,{x:o.x,z:o.z+1.85,y:1.65,air:1.65,game:364,v:pace(364,2).v})
  const first=lanternDistance(o,p)
  strikeLantern(world,o,lid,0,1,false)
  const next=lanternDistance(o,p)
  assert(next>first+.3)
  wave.pushOff(world,p,p,first+.01,1)
  wave.update(world,p,.25,0,false)
  assert(!o.hit&&!counts().stoneLantern)
  wave.pushOff(world,p,p,next+.01,1)
  wave.update(world,p,.25,0,false)
  assert(o.hit&&counts().stoneLantern===1)
})
