import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Observatory, steerFlight, DAWN, RINGS, BLACK_HOLE, PULSAR, BINARY, COMET } from '../src/observatory.js'
import { SPACE, pace } from '../src/rules.js'

function flight(hz,opening=DAWN,rate=0) {
  const rig=new Observatory(undefined,opening)
  const camera=new PerspectiveCamera(82,16/9,.062,540), hero=new Vector3()
  const p={running:true,yaw:0,pitch:0,turn:0,climb:0,game:SPACE+9,v:680}
  const m={fusion:1,spaceTime:rate ? 0 : 9}
  const hits=[]
  rig.reset(19)
  rig.onImpact=hit=>hits.push(hit.type)
  function tick(turn=0,climb=0) {
    steerFlight(p,{turn,climb},1/hz,rig.controlsLocked,rig)
    if (p.running) m.spaceTime+=1/hz
    if (rate) {
      p.game=SPACE+rate*m.spaceTime
      p.v=pace(p.game,7).v
    }
    rig.place(camera,hero,p,m,p.running ? p.v/hz : 0,false,1/hz)
  }
  return {p,rig,tick,hits}
}

test('The opening approach reserves steering time even while the orbital speed is rising',()=>{
  for (const rate of [1,12]) for (const hz of [15,60,120]) {
    const {rig,tick}=flight(hz,DAWN,rate)
    let crossing, lock, firstVisible
    for (let i=0;i<18*hz;i++) {
      tick()
      if (rig.serial<2) continue
      const planet=rig.incoming
      if (crossing===undefined) {
        crossing=i
        assert.equal(planet.opacity,0)
        assert(!planet.mesh.visible)
      }
      if (planet.mesh.visible) firstVisible??=i
      if (rig.controlsLocked) { lock=i; break }
    }
    assert(firstVisible>crossing && firstVisible<crossing+.3*hz)
    assert((lock-crossing)/hz>6.5 && (lock-crossing)/hz<9)
  }
})

test('A blast or black hole never queues the next approach during the camera return or a stop',()=>{
  for (const opening of [DAWN,BLACK_HOLE]) {
    const {rig,tick,p,hits}=flight(30,opening)
    p.v=2320
    let release
    for (let i=0;i<30*30;i++) {
      tick()
      if (rig.controlsLocked) assert.equal(rig.serial,2)
      if (hits.length && !rig.controlsLocked) { release=i; break }
    }
    assert(release>0 && rig.serial===2)
    p.running=false
    for (let i=0;i<90;i++) tick()
    p.running=true
    for (let i=0;i<30;i++) tick()
    assert.equal(rig.serial,2)
    for (let i=0;i<15;i++) tick()
    assert.equal(rig.serial,3)
    const next=rig.incoming
    assert(next.range>7.5*rig.pass.speed/680)
    for (let i=0;i<7*30;i++) {
      tick()
      assert(next.live && !rig.controlsLocked && rig.serial===3)
    }
  }
})

test('A light two-axis correction can reach a small core or one moving companion without moving the system',()=>{
  for (const hz of [30,120]) for (const type of [PULSAR,BLACK_HOLE,BINARY]) {
    const {rig,tick,hits,p}=flight(hz)
    // Use the ordinary off-axis placements, not the centred preview routes.
    rig.route=[RINGS,type,COMET].values()
    p.v=2320
    for(let i=0;i<hz*3 && rig.serial<2;i++) tick()
    const target=rig.incoming
    assert.equal(target.index,type)
    const origin=target.origin.clone()
    for(let i=0;i<hz*3;i++) tick()
    const delta=target.targets[0].attractor.clone().sub(rig.position)
    const drag=.08/Math.hypot(delta.x,delta.y)
    for(let i=0;i<hz*12 && !hits.length;i++) {
      const amount=i<.3*hz ? drag : 0
      tick(amount*delta.x,amount*delta.y)
      assert(target.origin.equals(origin))
    }
    assert.deepEqual(hits,[type===PULSAR ? 'pulsar' : type===BLACK_HOLE ? 'blackHole' : 'binaryStars'])
    assert(!rig.shot?.graze)
  }
})

test('Straight flight threads the belt, a firm turn breaks guidance and a comet never captures input',()=>{
  const {rig,tick,hits,p}=flight(60)
  rig.route=[RINGS,DAWN,COMET].values()
  for(let i=0;i<6*60;i++) tick()
  assert.equal(rig.incoming.index,DAWN)
  tick(.08,.04)
  assert.equal(rig.aimTarget,rig.incoming)
  tick(1)
  assert.equal(rig.aimTarget,null)
  for(let i=0;i<36;i++) tick(1)
  for(let i=0;i<8*60 && rig.serial<3;i++) tick()
  assert.deepEqual(hits,[])
  assert.equal(rig.incoming.index,COMET)
  for(let i=0;i<60;i++) tick()
  const yaw=p.yaw
  tick(-.1,.05)
  assert.equal(rig.aimTarget,null)
  assert.equal(p.yaw,yaw+p.turn*1.52/60)
})
