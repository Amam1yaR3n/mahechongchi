import { meetSwimmers, swimmerHit } from '../src/animal-contact.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { World } from '../src/world.js'
import { directKmh } from '../src/impact-speed.js'
import { pace, MACH_KMH } from '../src/rules.js'
import { drawFlyer, makeFlock, updateFlocks, flyerHit, brushFlyers } from '../src/pterosaur.js'
import { entryStyle, splash } from '../src/sea-reptile.js'
import { shoreDistance, surfaceKind } from '../src/terrain.js'

function sky() {
  const tile={landmarks:[.1,.2,.3].map(x=>['pterosaur',x,14,0,1,1,1,0xb35432,0])}
  makeFlock(tile)
  const world={height:()=>0,tiles:new Map([['sky',tile]])}
  const wave={time:0,nextFlyover:0}
  const p={x:0,y:0,z:46,yaw:0,v:72}
  tile.flock.forEach((o,i)=>Object.assign(o,{cx:i*7-7,cz:-17,phase:0,seed:.1+.4*i,level:12}))
  function step(mach,moved=0,reduced=false) {
    wave.time+=1/60
    updateFlocks(world,wave,p,1/60,moved,reduced,mach)
  }
  return {flock:tile.flock,step,p,tile,wave}
}

test('Cruising flyers alternate strokes and glides, with both wrist seams closed throughout a roll',()=>{
  const {flock,step,tile}=sky()
  assert.equal(tile.scenery.length,0)
  const o=flock[1]
  let min=1,max=0,distance=0,asymmetric=false
  for(let i=0;i<960;i++) {
    step(1)
    distance=Math.max(distance,Math.hypot(o.x,o.z))
    min=Math.min(o.glide,min)
    max=Math.max(o.glide,max)
  }
  assert.ok(max>.99 && min<.01 && distance>20)
  const scene=sky()
  const bird=scene.flock[0]
  for(let i=0;i<130;i++) {
    scene.step(24,i===0?1:0)
    const arms=[],tips=[]
    const batch={put(type,x,y,z,w) {
      if(type==='wingArm') arms.push([this.transform.clone(),w])
      if(type==='wingTip') tips.push(this.transform.clone())
    }}
    drawFlyer(batch,bird,true)
    assert.equal(batch.transform,null)
    assert.equal(tips.length,2)
    for (const [j,[m,w]] of arms.entries()) for (const chord of [-.32,1.5]) {
      const wrist=new Vector3(w,0,chord).applyMatrix4(m)
      const base=new Vector3(0,0,chord).applyMatrix4(tips[j])
      assert.ok(wrist.distanceTo(base)<1e-6)
    }
    if(Math.abs(tips[0].elements[1]-tips[1].elements[1])>1) asymmetric=true
  }
  assert.ok(asymmetric)
})

test('A flock scatters independently, crosses the original heading only once and recovers above terrain',()=>{
  const {flock,step,p}=sky()
  step(120,1)
  assert.equal(flock.filter(o=>o.gust?.overhead).length,1)
  const bird=flock.find(o=>o.gust.overhead)
  const crossing=(p.z-bird.gust.z)/(p.v+bird.gust.vz)
  assert.ok(flock.every(o=>o.gust.turns===3))
  assert.ok(flock.some(o=>o.gust.backward))
  p.yaw=Math.PI
  p.x=50
  let passed=false,folded=false
  for(let i=0;i<290;i++) {
    step(120)
    if (bird.gust && Math.abs(bird.gust.t-crossing)<1/120) {
      assert.ok(Math.abs(bird.x)<.4 && Math.abs(bird.z-(46-72*crossing))<.45 && bird.y>9)
      passed=true
    }
    for (const o of flock) {
      if (o.fold>.79) folded=true
      assert.ok(o.y>=5.49)
    }
  }
  assert.ok(folded && passed)
  assert.ok(flock.every(o=>!o.gust && !o.fold && !o.flail))
})

test('Altitude, subsonic avoidance, stalling and reduced motion select different wing responses',()=>{
  for (const [mach,turns] of [[.6,0],[2,0],[5,1],[14,2],[110,3]]) {
    const {flock,step,p}=sky()
    p.z=25
    flock[2].level=65
    step(mach,1)
    assert.equal(flock[0].gust.turns,turns)
    assert.equal(flock[0].gust.avoid,mach<1)
    assert.equal(flock[0].gust.stall,mach>=3 && mach<10)
    assert.ok(!flock[2].gust)
  }
  const {flock,step}=sky()
  step(120,1,true)
  assert.ok(flock.every(o=>o.gust && !o.gust.turns && !o.gust.overhead))
})

function ocean(game,reduced=false) {
  const w=new World(new Scene())
  w.refresh({x:192,z:-20352},4)
  const o=w.at(192,-20352).movers[0], wave=w.pressure
  const p={x:o.x-7,z:o.z+(game<120?16:40),v:pace(game,4).v,game,yaw:0,y:0,age:4,air:0}
  wave.update(w,p,1/60,1,reduced)
  return {w,o,p,wave,step:()=>wave.update(w,p,1/60,0,reduced)}
}

test('Sea reptiles dive, surge, breach or tumble, sink after impact, then swim again',()=>{
  for (const [game,mode] of [[60,'dive'],[150,'surge'],[200,'breach'],[270,'throw'],[400,'throw']]) {
    const {w,o,p,wave,step}=ocean(game)
    const f=o.flight
    assert.equal(f.mode,mode)
    assert.equal(!!f.overhead,game===400)
    const start=wave.chipIndex
    let depth=0,peak=0
    for(let i=0;i<320 && o.flight;i++) {
      step()
      depth=Math.max(depth,f.dip)
      peak=Math.max(peak,o.y)
      assert.ok(shoreDistance(w.at(o.x,o.z).grid,o.x,o.z)>0)
      if (i===9) {
        w.draw(p,wave.time)
        assert.ok(w.traffic.types.waterSheet.count>0)
      }
    }
    if (mode==='throw') assert.ok(peak>10 && depth>7 && f.entered)
    else if (mode==='breach') assert.ok(peak>1 && peak<3)
    else assert.ok(peak<1)
    assert.ok(wave.chipIndex>start && !o.flight && !o.hit && o.y===0)
    for (let i=0;i<160;i++) step()
    assert.equal(wave.splashes.length,0)
  }
})

test('Splash geometry responds to entry orientation, respects pause, and clears on era change',()=>{
  const {wave,w,o,p}=ocean(400,true)
  assert.ok(!o.flight.overhead && !o.flight.rate)
  for(const [pitch,roll,kind] of [[-1.3,0,'head'],[0,1.4,'side'],[0,0,'belly']]) {
    Object.assign(o.flight,{pitch,roll})
    assert.equal(entryStyle(o.flight),kind)
    splash(wave,w,o,o.flight,true)
    assert.equal(wave.splashes.at(-1).style,kind)
  }
  const t=wave.time
  wave.update(w,p,0,0,true)
  assert.equal(wave.time,t)
  w.refresh(p,5)
  assert.equal(wave.splashes.length,0)
  assert.equal(wave.animals.size,0)
})

test('Even at light speed reduced motion caps clearance, drift and time out of the water',()=>{
  const {o,step}=ocean(720,true)
  const f=o.flight
  assert.ok(!f.overhead && !f.rate && f.duration<.5)
  assert.ok(Math.hypot(f.vx,f.vz)<=10.01)
  for(let i=0;i<120;i++) {
    step()
    assert.ok(o.y<1)
  }
  assert.ok(!o.flight && !o.hit)
})

test('The main dinosaur route has nonblocking lake swimmers and no static duplicates in the sky',()=>{
  const w=new World(new Scene())
  const p={x:0,z:-153*96,y:0,age:4}
  w.refresh(p,4)
  assert.ok(w.at(p.x,p.z).swimmers.length)
  for(const tile of w.tiles.values()) for (const o of tile.swimmers??[]) {
    assert.equal(surfaceKind(tile,o.x,o.z),'lake')
    assert.ok(!tile.movers.includes(o) && !tile.objects.includes(o))
  }
  w.draw(p,0)
  assert.ok(!w.ground.types.pterosaur && w.traffic.types.wingArm.count>0)
})

test('Contact follows a moving wingtip, avoids empty air and never repeats during recovery',()=>{
 const {flock,p,tile,wave}=sky(),o=flock[0]
 Object.assign(o,{yaw:0,roll:.4,pitch:.15,fold:.31,beat:.56})
 let point
 drawFlyer({put(type){
   if(type==='wingTip')point=new Vector3(.48,.085,.55).applyMatrix4(this.transform)
 }},o,true)
 Object.assign(p,{x:point.x,y:point.y-.7,z:point.z+.35})
 assert(flyerHit(o,p,0,-1,.7))
 assert(!flyerHit(o,{...p,y:p.y+4},0,-1,.7))
 const world={tiles:new Map([['test',tile]]),pressure:wave}
 const limit=directKmh(o)
 brushFlyers(world,p,0,-1,.7,(limit-.01)/MACH_KMH,false)
 assert(!o.gust)
 brushFlyers(world,p,0,-1,.7,limit/MACH_KMH,false)
 assert(o.gust.direct && !o.gust.turns)
 o.gust=null
 brushFlyers(world,p,0,-1,.7,.7,false)
 assert(o.gust.direct && o.gust.turns===1)
 const first=o.gust
 brushFlyers(world,p,0,-1,.7,.7,false)
 assert.equal(o.gust,first)
})

test('Lake contact follows a visible back, passes over a submerged one and triggers a single reaction',()=>{
 const w=new World(new Scene())
 w.refresh({x:0,z:-14688},4)
 const o=w.at(0,-14688).swimmers[0]
 const p={x:o.x,y:0,z:o.z+.2,v:55.5,age:4,game:150,air:0,yaw:0}
 o.phase=Math.PI/.66
 assert(!swimmerHit(o,p,0,-1,.5))
 o.phase=0
 assert(swimmerHit(o,p,0,-1,.5))
 meetSwimmers(w,p,0,-1,.5,false)
 const first=o.flight
 assert(first?.direct && w.pressure.splashes.length)
 meetSwimmers(w,p,0,-1,.5,false)
 assert.equal(o.flight,first)
})
