import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { cloudVolume } from '../src/cumulus.js'
import { starPosition, solarRadius } from '../src/eclipse-planet.js'
import { Meteor } from '../src/meteor.js'
import { contact } from '../src/planet-impact.js'
import { DAWN, MAGMA, AURORA, ECLIPSE, RINGS, BINARY, PULSAR, BLACK_HOLE, unit, Observatory, steerFlight } from '../src/observatory.js'
import { DeepSpace } from '../src/space.js'
import { SPACE, pace } from '../src/rules.js'
import { createTally } from '../src/destruction.js'

const V=Vector3
const close=(a,b)=>assert(Math.abs(a-b)<1e-6, a+' != '+b)
function setup(aspect=16/9, space=false, opening=DAWN) {
  const sky=space ? new DeepSpace(opening) : null
  const camera=new PerspectiveCamera(82,aspect,.062,540), hero=new V()
  const rig=sky?.director || new Observatory(undefined,opening)
  rig.reset(19)
  const p={age:7,running:true,v:680,yaw:0,pitch:0,turn:0,climb:0,game:SPACE+9}
  const m={spaceTime:9,fusion:1,drive:1}
  const impacts=[], bursts=[]
  rig.onImpact=h=>impacts.push(h)
  rig.onBurst=h=>bursts.push(h)
  function tick(dt=1/60,reduced=false) {
    const moved=p.running?p.v*dt:0
    if (p.running) m.spaceTime+=dt
    rig.place(camera,hero,p,m,moved,reduced,dt)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    sky?.update(camera,640,p.yaw,moved,0)
    return hero.clone().project(camera)
  }
  return {p,rig,tick,impacts,bursts,camera,sky}
}

test('A swept ray reaches the entry side even when both endpoints miss the planet',()=>{
  const dir=new V(0,0,-1)
  close(contact(new V(0,0,5),dir,20,2),3)
  close(contact(new V(1.2,0,5),dir,20,2),3.4)
  assert.equal(contact(new V(2.01,0,5),dir,20,2),Infinity)
  assert.equal(contact(new V(0,0,5),dir,2.99,2),Infinity)
  assert.equal(contact(new V(0,0,-5),dir,20,2),Infinity)
  assert.equal(contact(new V(0,0,0),dir,20,2),Infinity)
})

for(const [kind,type] of [[DAWN,'rockPlanet'],[MAGMA,'magmaPlanet'],[AURORA,'icePlanet'],[ECLIPSE,'eclipsePlanet'],[RINGS,'ringPlanet'],[PULSAR,'pulsar']]) test(`Crossing the belt is safe and grazing planet ${kind} leaves a scar that can be struck again`,()=>{
  const {rig,p,tick,impacts,bursts}=setup()
  tick()
  const body=rig.systems[0]
  rig.position.copy(body.attractor).add(new V(1.62,.03,3))
  rig.velocity.set(0,0,-1)
  assert.equal(rig.collide(7,120,1/30),7)
  assert.equal(impacts.length,0)
  rig.next=Infinity
  body.index=kind
  const r=body.bodies[0].w
  rig.position.copy(body.attractor).add(new V(.967*r,0,3))
  const distance=rig.collide(7,120,1/30)
  assert(distance<3 && impacts.length===1 && impacts[0].graze)
  const hit=impacts[0], center=hit.center.clone()
  assert.equal(hit.delay,0)
  assert(!body.live && !body.mesh.visible)
  p.running=false
  for(let i=0;i<140;i++) tick()
  assert.equal(bursts.length,0)
  body.attractor.set(73,89,14)
  rig.position.copy(center).add(new V(0,0,3))
  rig.velocity.set(0,0,-1)
  close(rig.collide(7,120,1/30),3-r)
  assert.equal(impacts.length,2)
  assert(!hit.graze && hit.center.equals(center))
  assert.equal(hit.type,type)
  close(hit.incidence,1)
  rig.collide(7,120,1/30)
  assert.equal(impacts.length,2)
})

test('A direct hit holds at the surface, erupts once, releases the chase camera and leaves persistent debris',()=>{
  const {rig,sky,p,tick,impacts,bursts,camera}=setup(16/9,true)
  let lead=0
  for(let i=0;i<18*60 && !impacts.length;i++){
    tick()
    lead=Math.max(lead,rig.pass.approach)
  }
  assert.equal(impacts.length,1)
  const hit=impacts[0], initial=rig.position.clone()
  assert(lead>.8 && hit.incidence>.95 && !hit.graze)
  close(initial.distanceTo(hit.center),hit.radius)
  assert(sky.fractures[0].visible)
  const slab=sky.fractures[0].children[0].geometry
  const pos=slab.attributes.position
  assert(pos.count>12000 && slab.attributes.plate.count===pos.count)
  assert(pos.array.every(Number.isFinite))
  tick()
  assert(rig.position.equals(initial))
  const [shell]=sky.fractures[0].children
  const ground=sky.fractures[0].children.at(-1)
  assert(ground.visible && !shell.visible)
  for(let i=0;i<36;i++) tick()
  assert(ground.visible && !shell.visible && rig.position.equals(initial))
  assert.equal(rig.pass.meteorOpacity,0)
  assert.equal(hit.lift,0)
  const {waveRadius}=ground.material.uniforms
  const apparentRadius=()=>waveRadius.value*hit.radius/
    (rig.eye.distanceTo(initial)*Math.tan(camera.fov*Math.PI/360))
  const before=apparentRadius(), startRadius=waveRadius.value
  assert(before>.7 && before<1.1)
  assert(rig.eye.distanceTo(initial)<.013*hit.radius)
  for(let i=0;i<22;i++) tick()
  assert(ground.visible && rig.eye.distanceTo(initial)>.035*hit.radius)
  // The front still travels over the ground while receding on screen.
  assert(waveRadius.value>startRadius && apparentRadius()<before*.35)
  for(let i=0;i<13;i++) tick()
  assert(ground.visible && apparentRadius()<before*.14)
  assert(waveRadius.value<2*startRadius)
  for(let i=0;i<29;i++) tick()
  assert(shell.visible && !ground.visible)
  assert(rig.eye.distanceTo(hit.center)>1.7*hit.radius)
  assert.equal(bursts.length,0)
  for(let i=0;i<240 && rig.pass.cinematic;i++) tick()
  assert(hit.exited && hit.exit.dot(hit.entry)<-.8)
  assert.equal(bursts.length,1)
  assert(!rig.pass.cinematic)
  assert.equal(p.v,680)
  const origin=hit.center.clone()
  p.running=false
  rig.position.set(82,54,20)
  tick()
  assert(!sky.fractures[0].visible)
  rig.position.copy(origin).add(new V(0,0,6))
  for(let i=0;i<120;i++) tick()
  assert(sky.fractures[0].visible && origin.equals(hit.center))
  assert.equal(impacts.length,1)
  rig.reset(19)
  tick()
  assert(!sky.fractures.some(view=>view.visible))
  assert.equal(rig.shot,null)
})

test('The planet stays together until the meteor clears the far side and the faults finish heating',()=>{
  for (const hz of [15,30,120]) {
    const {rig,sky,tick,impacts,bursts,camera}=setup(16/9,true)
    for(let i=0;i<18*hz && !impacts.length;i++) tick(1/hz)
    const [hit]=impacts
    const {uniforms}=sky.fractures[0].children[0].material
    let transit=0,clear=0,progress=0,pressure=0,spray=0
    for (let i=0;i<6*hz && !bursts.length;i++) {
      tick(1/hz)
      assert(Number.isFinite(uniforms.burst.value))
      assert(uniforms.progress.value>=progress && uniforms.pressure.value>=pressure)
      progress=uniforms.progress.value
      pressure=uniforms.pressure.value
      const breakout=uniforms.breakout.value
      if (breakout>=0) {
        assert(hit.exited && !bursts.length)
        close(breakout,hit.time-hit.exitTime)
        if (!spray) close(breakout,0)
        spray++
      }
      if (!hit.exited) {
        assert(!bursts.length && !pressure)
        if (progress>0) {
          assert(rig.position.distanceTo(hit.center)<hit.radius)
          close(rig.pass.meteorOpacity,0)
          transit++
        }
      } else if (!bursts.length && rig.pass.meteorOpacity>.99) {
        assert(rig.position.distanceTo(hit.center)>hit.radius)
        assert(progress===1 && pressure>0 && pressure<1)
        clear++
      }
    }
    assert(transit>1.3*hz && clear>.4*hz)
    assert(spray>=.28*hz && spray<.4*hz)
    assert.equal(uniforms.breakout.value,-1)
    assert.equal(bursts.length,1)
    assert.equal(pressure,1)
    assert(hit.time-hit.exitTime>=.55 && hit.time-hit.exitTime<.57+1/hz)
    const fov=camera.fov, range=rig.eye.distanceTo(hit.center)
    let peak=fov
    for(let i=0;i<.35*hz;i++) {
      tick(1/hz)
      peak=Math.max(peak,camera.fov)
    }
    assert(peak>69 && rig.eye.distanceTo(hit.center)>range*1.2)
    assert.equal(bursts.length,1)
  }
})

test('Mantle streams follow their own plates and the shock reaches the lens only once',()=>{
  const crossings=[]
  for(const aspect of [16/9,.49]) {
    const {rig,sky,tick,impacts,bursts}=setup(aspect,true)
    for(let i=0;i<18*60 && !impacts.length;i++) tick()
    const [hit]=impacts
    const [shell,...rest]=sky.fractures[0].children
    const vents=rest.find(mesh=>mesh.geometry.attributes.plate)
    assert.equal(vents.geometry.instanceCount,147)
    const seeds=shell.geometry.attributes.plate
    const distinct=new Set()
    for(let i=0;i<seeds.count;i++) distinct.add(seeds.getW(i))
    assert.equal(distinct.size,vents.geometry.instanceCount)
    const jets=vents.geometry.attributes.plate
    for(let i=0;i<jets.count;i++) assert(distinct.delete(jets.getW(i)))
    for(let i=0;i<260 && !bursts.length;i++){
      assert(!vents.visible && hit.frontRadius===0 && hit.waveHit===Infinity)
      tick()
    }
    assert(vents.visible)
    assert.equal(sky.rocks.material.uniforms.clearance.value,0)
    let last=0
    for(let i=0;i<85;i++){
      assert(hit.frontRadius>=last)
      last=hit.frontRadius
      close(vents.material.uniforms.frontRadius.value,last)
      if(hit.waveHit===Infinity) assert(last*hit.radius<rig.eye.distanceTo(hit.center))
      tick()
    }
    assert(!vents.visible)
    assert(hit.waveHit>.09 && hit.waveHit<.8)
    crossings.push(hit.waveHit)
    for(let i=0;i<54;i++)tick()
    assert.equal(hit.waveHit,crossings.at(-1))
    assert(!rig.controlsLocked)
  }
  assert(crossings[1]>crossings[0])
})

test('The impact camera owns steering in both orientations and speeds, except with reduced motion',()=>{
  for (const aspect of [.49,16/9]) for(const fast of [false,true]) for(const reduced of [false,true]) {
    const {rig,p,tick,impacts,bursts,camera}=setup(aspect)
    if(fast) {p.game=SPACE+720; p.v=pace(p.game,7).v}
    let orbit=0
    for(let i=0; i<2400;i++) {
      const steer=rig.shot && rig.shot.time>.22 && rig.shot.time<.62
      steerFlight(p,{turn:steer?.37:0,climb:steer?.24:0},1/30,rig.controlsLocked)
      const head=tick(1/30,reduced)
      if(rig.pass.cinematic) {
        assert(rig.controlsLocked)
        orbit++
        assert(Math.abs(head.x)<1 && Math.abs(head.y)<1,JSON.stringify({aspect,fast,i,t:rig.shot.time,head}))
        assert(camera.position.toArray().every(Number.isFinite))
      }
      if (impacts.length && !rig.shot) break
    }
    assert.equal(impacts.length,1)
    assert.equal(bursts.length,1)
    if (reduced) assert(p.yaw>.1 && p.pitch>.05)
    else assert(p.yaw===0 && p.pitch===0)
    assert(!rig.controlsLocked)
    assert.equal(impacts[0].delay>0,!reduced)
    assert(reduced?orbit===0:orbit>80)
  }
})

test('Multiple rounds can reuse the debris pool without losing a destruction record',()=>{
  const {rig,tick}=setup()
  const tally=createTally(()=>{})
  let n=0
  rig.onImpact=hit=>{
    if (!hit.graze) {
      const object={type:hit.type}
      tally.record(object)
      tally.record(object)
      n++
    }
  }
  for(let i=0;i<5;i++) {
    rig.reset(i)
    for(let j=0;j<18*15;j++) tick(1/15)
  }
  assert.equal(n,5)
  assert.deepEqual(tally.take(),{rockPlanet:5})
})

test('The cloud belt has clear boundaries and distinct sunlit and shaded volumes at each height',()=>{
  const texture=cloudVolume()
  assert.equal(cloudVolume(),texture)
  assert(texture.isData3DTexture)
  const {width,height,depth,data}=texture.image
  for(const [start,end] of [[0,1],[1,15],[15,36],[36,depth-1],[depth-1,depth]]){
    let dense=0, sun=0, shade=0
    for(let i=4*width*height*start;i<4*width*height*end;i+=4) {
      if(data[i]<145) continue
      dense++
      if(data[i+1]>155) sun++
      if(data[i+1]<40) shade++
    }
    if(start===0 || end===depth) assert.equal(dense,0)
    else {
      assert(dense>.015*width*height*(end-start))
      assert(sun>.07*dense && shade>.07*dense)
    }
  }
})

// Mirror the sphere shader's four extreme rays. The whole frustum must
// fit inside the disc, with a margin for the luminous rim.
function surfaceFillsView(camera,eye,frame) {
  const tan=Math.tan(camera.fov*Math.PI/360)
  for (const x of [-1,1]) for (const y of [-1,1]) {
    const ray=new V(x*camera.aspect*tan,y*tan,-1).normalize().applyMatrix3(frame)
    if (eye.dot(ray)>=0 || ray.cross(eye).length()>=.99) return false
  }
  return true
}

test('The disc grows continuously into the dive while distant stars keep their scale',()=>{
  for (const opening of [DAWN,MAGMA,AURORA,ECLIPSE,RINGS,BINARY,-BINARY,PULSAR]) {
    for (const [aspect,hz,speed] of [[16/9,30,680],[.49,60,2320],[32/9,30,2320]]) {
      const {rig,camera,tick,sky,p}=setup(aspect,true,opening)
      p.v=speed
      let lastSize, lastTan, lastSky, start, filled=false
      for (let i=0;i<hz*18;i++) {
        tick(1/hz)
        const system=rig.systems.find(s=>s.live && s.index===Math.abs(opening))
        if (!system) continue
        const body=system.bodies[opening<0 ? 1 : 0]
        const distance=system.eye.clone().sub(body).length()/body.w
        const tan=Math.tan(camera.fov*Math.PI/360)
        // Apparent diameter relative to the diagonal, from the tangent
        // ray of the sphere. Include both camera motion and focal length.
        const size=1/(Math.sqrt(distance*distance-1)*tan*Math.hypot(1,aspect))
        const stars=sky.uniforms.zoom.value/tan
        if (size>=.2) {
          start ??= i
          assert(size>lastSize && size/lastSize<1.24**(30/hz),JSON.stringify({opening,aspect,i,size,lastSize}))
          assert(lastTan/tan<1.15**(30/hz))
          close(stars,lastSky)
          if (size>=1) {
            assert((i-start)/hz>=.28)
            filled=true
            break
          }
        }
        lastSize=size
        lastTan=tan
        lastSky=stars
      }
      assert(filled,JSON.stringify({opening,aspect}))
    }
  }
})

test('Every dive hides the limb until the camera leaves the surface shockwave',()=>{
  for (const opening of [DAWN,MAGMA,AURORA,ECLIPSE,RINGS,BINARY,-BINARY,PULSAR]) {
    for (const aspect of [.49,16/9,32/9]) {
      const {rig,camera,tick,impacts}=setup(aspect,false,opening)
      let descent=0, hold=0, revealed=false
      // Allow the longer compact-star approach, then time the reveal from contact.
      for (let i=0;i<20*60;i++) {
        const head=tick(1/60)
        const hit=impacts[0]
        if (hit) {
          const eye=rig.eye.clone().sub(hit.center).divideScalar(hit.radius)
          if (!surfaceFillsView(camera,eye,rig.frame)) {
            assert(hit.lift>0, 'Limb visible before pullback on '+opening)
            revealed=true
            break
          }
          if (!hit.lift) hold++
          if (hit.time>hit.delay+.4) break
        } else if (rig.pass.descent>.9) {
          const system=rig.systems.find(s=>s.live && s.index===Math.abs(opening))
          const body=system.bodies[opening<0 ? 1 : 0]
          const eye=system.eye.clone().sub(body).divideScalar(body.w)
          assert(surfaceFillsView(camera,eye,system.frame),JSON.stringify({opening,aspect,i}))
          assert(Math.abs(head.x)<.8 && Math.abs(head.y)<.8)
          descent++
        }
      }
      // Bodies without a cloud deck now cross the close-up in about a second.
      const star=opening===PULSAR || Math.abs(opening)===BINARY
      assert(star ? descent>=45 && descent<75 : descent>120,JSON.stringify({opening,aspect,descent}))
      assert(hold>=38 && revealed,JSON.stringify({opening,aspect,hold,revealed}))
    }
  }
})

test('Stellar dives accelerate towards the surface and retain the incoming trail at contact',()=>{
  for (const opening of [PULSAR,BINARY,-BINARY]) for (const [aspect,hz] of [[16/9,30],[.49,120]]) {
    const {rig,camera,tick,impacts}=setup(aspect,false,opening)
    const heights=[.68,.32,.17,.08,.037,.007], samples=[]
    for (let i=0;i<hz*18 && !impacts.length;i++) {
      tick(1/hz)
      const system=rig.systems.find(s=>s.live && s.index===Math.abs(opening))
      if (!system) continue
      const star=system.targets[opening<0 ? 1 : 0]
      const r=star.bodies[0].w
      if (rig.position.distanceTo(star.attractor)/r-1 < heights[samples.length]) {
        const depth=rig.eye.distanceTo(star.attractor)/r-1
        samples.push({time:i/hz,span:depth*Math.tan(camera.fov*Math.PI/360)})
      }
    }
    assert.equal(samples.length,heights.length)
    assert.equal(impacts.length,1)
    let rate=2.5
    for(let i=1;i<samples.length;i++) {
      const a=samples[i-1], b=samples[i]
      const growth=Math.log(a.span/b.span)/(b.time-a.time)
      assert(growth>rate,JSON.stringify({opening,aspect,i,rate,growth}))
      rate=growth
    }
    const {span,width}=rig.pass
    while(impacts[0].time<.16) {
      tick(1/hz)
      close(rig.pass.span,span)
      close(rig.pass.width,width)
    }
  }
})

test('The cloud bank keeps expanding in view as the camera settles into the dive',()=>{
  for (const hz of [30,120]) for (const aspect of [16/9,.49]) {
    const {rig,p,camera,tick}=setup(aspect)
    if (aspect<1) {p.game=SPACE+720; p.v=pace(p.game,7).v}
    let previous, samples=0
    for(let i=0;i<18*hz;i++) {
      tick(1/hz)
      const rock=rig.systems.find(s=>s.live && s.index===0)
      if (!rock) continue
      const radius=rock.bodies[0].w
      const height=rig.position.distanceTo(rock.attractor)/radius-1
      if (height>.55) continue
      if (height<.22) break
      // Use the middle of the cloud belt as a reference plane. Its
      // apparent scale depends on both camera distance and field of view.
      const range=rig.eye.distanceTo(rock.attractor)/radius-1.15
      const halfHeight=range*Math.tan(camera.fov*Math.PI/360)
      if (previous) {
        const expansion=hz*Math.log(previous/halfHeight)
        assert(expansion>1.75, `Cloud expansion fell to ${expansion}/s at height ${height}`)
        samples++
      }
      previous=halfHeight
    }
    assert(samples>hz*.36)
  }
})

test('The dive spends over two seconds in the cloud belt and clears it before impact at either flight speed',()=>{
  for (const hz of [30,120]) for (const aspect of [16/9,.49]) {
    const {rig,p,tick,impacts,camera}=setup(aspect)
    if (aspect<1) {p.game=SPACE+720; p.v=pace(p.game,7).v}
    const heights=[.288,.21,.115,.042,.028], times=[]
    for(let i=0;i<18*hz && !impacts.length;i++) {
      const head=tick(1/hz)
      const rock=rig.systems.find(s=>s.live && s.index===0)
      if (rock) {
        const height=rig.position.distanceTo(rock.attractor)/rock.bodies[0].w-1
        if (height<heights[times.length]) {
          assert.equal(rig.pass.clouds,rock)
          times.push(i/hz)
        }
      }
      if (times.length) {
        assert.equal(rig.pass.descent,1)
        assert(Math.abs(head.x)<.8 && Math.abs(head.y)<.8)
        const halfHeight=camera.position.length()*Math.tan(camera.fov*Math.PI/360)
        assert(rig.pass.width/halfHeight<.026)
      }
      if (impacts.length) times.push(i/hz)
    }
    assert.equal(times.length,6)
    for (let i=1;i<5;i++) assert(times[i]-times[i-1]>.12)
    assert(times[4]-times[0]>2.4 && times[4]-times[0]<2.8)
    assert(times[5]-times[4]>.2 && times[5]-times[4]<.4)
    assert.equal(rig.pass.clouds,null)
    const [hit]=impacts
    const eye=rig.eye.distanceTo(hit.center)/hit.radius
    assert(eye>1 && eye<1.02)
  }
})

test('The meteor heats up at the cloud tops and cools before the ground, lighting the same air it crosses',()=>{
  for (const hz of [30,120]) {
    const {rig,p,sky,tick,camera,impacts}=setup(16/9,true)
    const meteor=new Meteor(), hero=new V()
    let last=0, peak=false, cooled=false
    for (let i=0;i<18*hz && !impacts.length;i++) {
      tick(1/hz)
      const {heating,clouds}=rig.pass
      assert(heating>=0 && heating<=1 && Math.abs(heating-last)<3.8/hz)
      last=heating
      if (!heating) {
        if (peak && !impacts.length) cooled=true
        continue
      }
      assert(clouds && !cooled)
      const h=rig.position.distanceTo(clouds.attractor)/clouds.bodies[0].w-1
      assert(h>.05 && h<.75)
      close(clouds.mesh.material.uniforms.heating.value,heating)
      if (heating===1 && !peak) {
        assert(h>.21 && h<.32)
        close(sky.cloudWake.material.uniforms.heating.value,1)
        const motion={fusion:1,drive:1,spaceTime:i/hz}
        meteor.update(camera,hero,p,motion,false)
        close(meteor.u.heating.value,1)
        assert(meteor.coords.array.every(Number.isFinite))
        meteor.update(camera,hero,p,motion,true)
        close(meteor.u.heating.value,0)
        peak=true
      }
    }
    assert(peak && cooled && impacts.length===1)
    close(rig.pass.heating,0)
  }
})

test('Release and drag cannot interrupt the dive, change the strike or steer the exit',()=>{
  for (const hz of [15,30,120]) {
    const {rig,p,tick,impacts,bursts}=setup()
    for(let i=0;i<18*hz && !rig.controlsLocked;i++) tick(1/hz)
    assert(rig.controlsLocked && rig.pass.clouds && !impacts.length)
    const {pitch,yaw}=p
    p.turn=.8
    p.climb=-.9
    for(let i=0;i<10*hz && rig.controlsLocked;i++) {
      p.running=false
      steerFlight(p,{turn:1,climb:-1},1/hz,rig.controlsLocked)
      assert(p.running && p.turn===0 && p.climb===0)
      tick(1/hz)
      close(p.pitch,pitch)
      close(p.yaw,yaw)
    }
    assert.equal(impacts.length,1)
    assert.equal(bursts.length,1)
    assert(impacts[0].exited && !rig.pass.cinematic && !rig.controlsLocked)
    steerFlight(p,{turn:1,climb:-1},1/hz,rig.controlsLocked)
    assert(p.yaw>yaw && p.pitch<pitch)
  }
})

test('An orbital miss stays steerable and a restart clears the automatic dive',()=>{
  const {rig,p,tick}=setup()
  tick()
  const rock=rig.systems[0]
  rock.place(rig,1)
  rig.next=Infinity
  const r=rock.bodies[0].w
  rig.position.copy(rock.attractor).add(new V(1.46*r,0,.97*r))
  rig.offset.set(-.25,0,0)
  tick()
  assert(rig.pass.descent>.9 && !rig.controlsLocked)
  steerFlight(p,{turn:1,climb:1},1/60,rig.controlsLocked)
  assert(p.yaw>0 && p.pitch>0)
  rig.position.copy(rock.attractor).add(new V(0,0,1.55*r))
  tick()
  assert(rig.controlsLocked)
  rig.reset(19)
  assert(!rig.controlsLocked && !rig.pass.cinematic)
})

test('An oblique approach holds the impact in view as the front spreads',()=>{
  for (const hz of [30,120]) for (const aspect of [.49,16/9]) {
    const {rig,p,tick,impacts,camera}=setup(aspect)
    p.game=SPACE+720
    p.v=pace(p.game,7).v
    tick(1/hz)
    const rock=rig.systems[0]
    rig.next=Infinity
    rock.place(rig,1)
    const r=rock.bodies[0].w
    // Start with the lateral gravitational displacement already settled.
    rig.offset.set(-.25,0,0)
    rig.position.copy(rock.attractor).add(new V(.67*r,0,.745*r))
    for (let i=0;i<hz && !impacts.length;i++) tick(1/hz)
    const [hit]=impacts
    assert(hit.incidence>.6 && hit.incidence<.85,hit.incidence.toString())
    const point=rig.position.clone()
    let last=rig.eye.distanceTo(point)
    for(let i=1;i<1.3*hz;i++) {
      steerFlight(p,{turn:.36,climb:.28},1/hz,rig.controlsLocked)
      const head=tick(1/hz)
      const distance=rig.eye.distanceTo(point)
      if(i/hz<.63) {
        assert(distance<r*.014,JSON.stringify({distance,r,t:hit.time,d:hit.delay}))
        assert.equal(hit.lift,0)
        assert(surfaceFillsView(camera,rig.eye.clone().sub(hit.center).divideScalar(r),rig.frame))
      }
      if(i/hz>.5 && hit.time<hit.delay) assert(Math.abs(head.x)<.05 && Math.abs(head.y)<.05)
      assert(distance/last<Math.exp(9/hz))
      last=distance
    }
    assert(last>.15*r && p.pitch===0 && p.yaw===0)
    assert(camera.position.toArray().every(Number.isFinite))
  }
})

test('The cloud wake sweeps faster from the first veil to the lower deck',()=>{
  for (const opening of [DAWN,MAGMA,AURORA,ECLIPSE,RINGS]) {
    const {sky,rig,tick,impacts}=setup(16/9,true,opening)
    const {travel}=sky.cloudWake.material.uniforms
    const heights=[.56,.34,.18,.07], rates=[]
    for (let i=0;i<60*14 && !impacts.length && rates.length<heights.length;i++) {
      const before=travel.value
      tick()
      const body=rig.pass.clouds
      if (!body || !sky.cloudWake.visible) continue
      const h=rig.position.distanceTo(body.attractor)/body.bodies[0].w-1
      if (h<=heights[rates.length]) rates.push(60*(travel.value-before))
    }
    assert.equal(rates.length,heights.length)
    for(let i=1;i<rates.length;i++) assert(rates[i]>rates[i-1],rates.join(','))
  }
})

test('Cloud wisps move to both sides of the flight path, stay in place on pause and clear below the clouds',()=>{
  for (const hz of [30,120]) {
    const {rig,sky,p,tick,impacts}=setup(16/9,true)
    const wake=sky.cloudWake, {birth,push}=wake.geometry.attributes
    const {travel}=wake.material.uniforms
    for(let f=0;f<18*hz && travel.value<1.05;f++) tick(1/hz)
    assert(wake.visible && travel.value>=1.05)
    const axis=rig.pass.clouds.trailAxis
    let left=0, right=0, newest=0
    for(let i=0;i<push.count;i++) {
      const direction=new V().fromBufferAttribute(push,i)
      close(direction.length(),1)
      if(direction.x<-.6) left++
      if(direction.x>.6) right++
      if(birth.getW(i)>birth.getW(newest)) newest=i
    }
    assert(left>20 && right>20)
    // Older impulses retain the heading at release as gravity curves the path.
    close(new V().fromBufferAttribute(push,newest).dot(axis),0)
    const point=new V().fromBufferAttribute(birth,newest)
    const before=travel.value
    p.running=false
    tick(1/hz)
    close(travel.value,before)
    p.running=true
    steerFlight(p,{turn:.6,climb:.2},1/hz)
    tick(1/hz)
    assert(travel.value>before)
    assert(point.equals(new V().fromBufferAttribute(birth,newest)))
    for(let f=0;f<5*hz && !impacts.length;f++) tick(1/hz)
    assert.equal(impacts.length,1)
    assert(!wake.visible)
    close(travel.value,0)
  }
})

test('Four planets on the straight route can be struck in the first round with separate debris and records',()=>{
  const {rig,sky,tick,impacts,bursts}=setup(16/9,true)
  const tally=createTally(()=>{})
  const types=[]
  rig.onBurst=hit=>{
    bursts.push(hit)
    types.push(hit.type)
    close(hit.burst-hit.exitTime,.56)
    assert(hit.delay>0)
    tally.record({type:hit.type})
  }
  let sprays=0
  for(let i=0;i<120*30 && bursts.length<4;i++){
    tick(1/30)
    for(const hit of new Set(impacts)){
      const view=sky.fractures[rig.impacts.indexOf(hit)]
      if(!view.visible) continue
      const shell=view.children[0], fan=view.children.find(mesh=>mesh.geometry.attributes.source)
      const {icy,volcanic,variation,lavaTime}=shell.material.uniforms
      assert.equal(icy.value,hit.type==='icePlanet')
      assert.equal(volcanic.value,hit.type==='magmaPlanet')
      assert.equal(variation.value,hit.variation)
      assert(Number.isFinite(lavaTime.value))
      if(fan.visible){
        assert(volcanic.value && hit.progress>.2)
        assert.equal(fan.geometry.attributes.source.count*fan.geometry.attributes.source.meshPerAttribute,fan.geometry.instanceCount)
        if(!hit.exited) sprays++
      }
    }
  }
  assert.deepEqual(types,['rockPlanet','eclipsePlanet','magmaPlanet','icePlanet'])
  assert(sprays>0)
  assert.deepEqual(tally.take(),{rockPlanet:1,magmaPlanet:1,icePlanet:1,eclipsePlanet:1})
  rig.reset(19)
  tick()
  assert(sky.fractures.every(view=>!view.visible))
})

test('Magma entry takes the controls through the blast, with a quiet reduced-motion path',()=>{
  for (const reduced of [false,true]){
    const {rig,sky,tick,impacts,bursts}=setup(.49,true,MAGMA)
    const view=sky.fractures[0]
    const fan=view.children.find(mesh=>mesh.geometry.attributes.source)
    let ash=false, contact=false, surge=false
    for(let i=0;i<3000;i++){
      tick(1/60,reduced)
      if(sky.cloudWake.visible){
        assert(sky.cloudWake.material.uniforms.volcanic.value && rig.controlsLocked)
        ash=true
      }
      if(reduced) assert(!rig.controlsLocked && !(view.visible && fan.visible))
      if(view.visible && view.children.at(-1).visible) contact=true
      if(view.visible && fan.visible && rig.shot?.exited) surge=true
      if(bursts.length && !rig.shot) break
    }
    assert.equal(impacts.length,1)
    assert.equal(bursts.length,1)
    assert.equal(bursts[0].type,'magmaPlanet')
    assert.equal(ash,!reduced)
    assert.equal(contact,!reduced)
    assert.equal(surge,!reduced)
    assert(!rig.controlsLocked && !rig.shot && !fan.visible)
  }
})

test('The magnetic curtains follow the actual ice strike, detach after breakout and fade before chase',()=>{
  for (const reduced of [false,true]){
    const {rig,sky,tick,impacts,bursts}=setup(.49,true,AURORA)
    const view=sky.fractures[0]
    const curtains=view.children.find(mesh=>mesh.geometry.attributes.oval)
    const u=curtains.material.uniforms
    let approach=false, snow=false, lit=false, released=false
    for(let i=0;i<3000;i++){
      tick(1/60,reduced)
      const planet=rig.systems.find(body=>body.live && body.icy)
      if(planet?.mesh.visible){
        assert(planet.aurora.visible && planet.aurora.geometry===curtains.geometry)
        assert.equal(planet.aurora.geometry.instanceCount,4)
        approach=true
      }
      if(sky.cloudWake.visible){
        assert(rig.controlsLocked && sky.cloudWake.material.uniforms.icy.value)
        snow=true
      }
      if(!impacts.length) continue
      const [hit]=impacts
      assert.equal(hit.type,'icePlanet')
      assert(view.children[0].material.uniforms.icy.value)
      if(curtains.visible){
        assert(u.impact.value.distanceTo(hit.entry.clone().applyMatrix3(hit.local))<1e-6)
        close(u.charge.value,reduced ? 0 : hit.progress)
        close(u.release.value,Math.max(0,hit.time-hit.burst))
        if(!hit.exited) assert.equal(u.contraction.value,0)
        if(reduced){
          assert.equal(u.clock.value,0)
          assert.equal(u.contraction.value,0)
        }
        if(u.charge.value>.5 && !hit.exited) lit=true
        if(u.release.value>.1) released=true
      }
      if(bursts.length && !rig.shot) break
    }
    assert(approach && released)
    assert.equal(snow,!reduced)
    assert.equal(lit,!reduced)
    assert.equal(bursts.length,1)
    assert(!curtains.visible && !rig.controlsLocked)
  }
})

test('A sequence of rock, ice and lava transitions into each dive without a camera cut',()=>{
  const {rig,p,tick,impacts,camera}=setup()
  rig.reset(11)
  p.v=740
  const previous=camera.quaternion.clone()
  for(let i=0;i<90*30 && impacts.length<3;i++){
    tick(1/30)
    if(i) assert(previous.angleTo(camera.quaternion)<.16)
    previous.copy(camera.quaternion)
  }
  assert.deepEqual(impacts.map(hit=>hit.type),['rockPlanet','icePlanet','magmaPlanet'])
})

test('Eclipse aligns with the backlight before breakup and exposes a surviving star instead of a hot core',()=>{
  for (const [aspect,reduced] of [[16/9,false],[.49,false],[16/9,true]]) {
    const {rig,sky,tick,impacts,bursts}=setup(aspect,true,ECLIPSE)
    let charge=0, exposed=false
    for (let i=0;i<4200;i++) {
      tick(1/60,reduced)
      const hit=impacts[0]
      if (!hit) continue
      assert.equal(hit.type,'eclipsePlanet')
      const [shell,core]=sky.fractures[0].children
      const [star]=rig.suns.children
      assert(star.visible && star.parent.parent===sky.scene)
      assert.equal(star.material.uniforms.opacity.value,1)
      const expected=new V(...starPosition).add(rig.eye.clone().sub(hit.center)
        .applyMatrix3(hit.local).multiplyScalar(-1/hit.radius))
      close(star.material.uniforms.star.value.distanceTo(expected),0)
      assert(!core.visible)
      if (reduced) assert.equal(rig.pass.eclipse,null)
      if (!reduced && hit.exited && hit.time<hit.burst) {
        assert.equal(rig.pass.eclipse,hit)
        assert(rig.pass.sunView.z<0)
        assert(rig.eye.clone().sub(hit.center).normalize().dot(hit.solarAxis)>.95)
        if (shell.material.uniforms.pressure.value>.5) charge++
      }
      if (hit.time>hit.burst+1) {
        exposed=sky.fractures[0].visible && star.visible
        break
      }
    }
    assert(reduced || charge>10)
    assert(exposed)
    assert.equal(bursts.length,1)
    assert.equal(rig.pass.eclipse,null)
  }
})

test('Flying past the eclipsing planet and through the star never culls the photosphere with the planet',()=>{
  for(const [aspect,hz] of [[16/9,30],[.49,120]]) {
    const {rig,p,tick,impacts,sky}=setup(aspect,true,ECLIPSE)
    const dt=1/hz
    for(let i=0;i<5*hz && rig.serial<2;i++) tick(dt)
    const planet=rig.incoming
    const [sun]=rig.suns.children
    const {star,opacity}=sun.material.uniforms
    const target=new V(...starPosition).applyMatrix3(planet.inverse.clone().transpose())
      .multiplyScalar(planet.bodies[0].w).add(planet.attractor)
    const aim=target.clone().sub(rig.position).normalize()
    p.yaw=Math.atan2(aim.x,-aim.z)
    p.pitch=Math.asin(aim.y)
    let entered=false, left=false, behind=false
    for(let i=0;i<18*hz;i++) {
      tick(dt)
      const offset=target.clone().sub(rig.eye)
      const depth=offset.dot(aim)
      if (depth>8) continue
      if (!planet.mesh.visible && depth>5) behind=true
      if (depth< -5) { left=true; break }
      assert(sun.visible && opacity.value===1)
      assert.equal(rig.serial,2)
      close(star.value.distanceTo(offset.applyMatrix3(planet.inverse).divideScalar(sun.radius)),0)
      if(star.value.length()<solarRadius) {
        entered=true
        assert(!sky.rocks.visible && !rig.controlsLocked)
      }
    }
    assert(behind && entered && left)
    assert.equal(impacts.length,0)
    for (let i=0;i<2*hz;i++) tick(dt)
    assert(rig.serial>2 && !rig.suns.crossing)
    rig.reset()
    assert(!sun.visible && rig.suns.clearance===1)
  }
})

test('The ordinary opening keeps the ring crossing clear, but a bank into the globe breaks it',()=>{
  const {rig,tick,impacts}=setup()
  for(let i=0;i<230;i++) {
    tick()
    assert(!rig.controlsLocked)
    assert.equal(rig.pass.descent,0)
  }
  assert(rig.distance>8 && !impacts.length)
  const flight=setup()
  for(let i=0;i<700 && !flight.impacts.length;i++) {
    steerFlight(flight.p,{turn:i>0 && i<12 ? .78 : 0,climb:0},1/60,flight.rig.controlsLocked)
    flight.tick()
  }
  const [hit]=flight.impacts
  assert.equal(hit.type,'ringPlanet')
  assert(!hit.graze && hit.delay>0 && flight.rig.controlsLocked)
})

test('The blast crosses the belt from the inside out before the debris clears',()=>{
  for (const [aspect,reduced] of [[16/9,false],[.49,false],[16/9,true]]) {
    const {sky,rig,bursts,impacts,tick}=setup(aspect,true,RINGS)
    const view=sky.fractures[0]
    const belt=view.getObjectByName('ringBelt'), debris=view.getObjectByName('ringDebris')
    let inside=0, crossing=0, clear=0
    for (let i=0;i<2100;i++) {
      tick(1/60,reduced)
      const [hit]=impacts
      if(!hit) continue
      assert.equal(hit.type,'ringPlanet')
      assert.equal(rig.rings,null)
      assert(!reduced || !debris.visible)
      if(!hit.exited) continue
      close(hit.burst-hit.exitTime,.56)
      const age=hit.time-hit.burst
      if(age<0) {
        assert(belt.visible && !debris.visible)
        inside++
      } else if(hit.frontRadius>1.28 && hit.frontRadius<2.33) {
        assert(belt.visible && debris.visible===!reduced)
        close(belt.material.uniforms.frontRadius.value,hit.frontRadius)
        assert.equal(hit.waveHit,Infinity)
        crossing++
      } else if(age>.61 && age<.92) {
        assert(!belt.visible && debris.visible===!reduced)
        clear++
      } else if(age>2.25) {
        assert(!belt.visible && !debris.visible)
        break
      }
    }
    assert(inside>25 && crossing>15 && clear>14)
    assert.equal(bursts.length,1)
    assert(!rig.controlsLocked)
  }
})

test('A binary is two collision spheres, with a clear passage and a second target after a graze',()=>{
  const {rig,tick,impacts}=setup()
  tick()
  const system=rig.systems[0]
  system.index=BINARY
  system.origin.set(0,0,0)
  system.inverse.identity()
  system.phase=0
  rig.position.set(0,0,2)
  system.update(rig)
  const [warm,cold]=system.stars
  rig.velocity.set(0,0,-1)
  close(rig.collide(4,10,1/60),4)
  assert.equal(impacts.length,0)
  rig.position.copy(warm.attractor).add(new V(0,.65,2))
  rig.collide(4,10,1/60)
  const [hit]=impacts
  assert(hit.graze && hit.binary && !hit.pair.cold)
  const other=hit.pair.other.clone()
  hit.time=2
  rig.position.copy(other).add(new V(0,0,2))
  close(rig.collide(4,10,1/60),2-cold.bodies[0].w)
  assert(hit.pair.cold && hit.center.equals(other) && !hit.graze)
  assert(hit.pair.other.equals(warm.attractor))
})

test('A single binary record spans two detonations and the wave travels between the actual surfaces',()=>{
  for(const opening of [BINARY,-BINARY]) for(const [aspect,reduced] of [[.49,false],[16/9,false],[16/9,true]]){
    const {rig,tick,sky,impacts,bursts}=setup(aspect,true,opening)
    const view=sky.fractures[0], stars=view.getObjectByName('binaryStars')
    let crossed=false, echoed=false
    for(let i=0;i<1950;i++){
      const point=tick(1/30,reduced)
      const [hit]=impacts
      if(!hit) continue
      if(!rig.shot) break
      assert(hit.binary && !hit.graze && hit.pair.cold===(opening<0))
      assert.equal(rig.controlsLocked,!reduced)
      assert(!view.children[0].visible)
      if(!hit.exited) continue
      const {arrival,reply,ratio,offset}=hit.pair
      const age=hit.time-hit.burst
      close((offset.length()-1-ratio)*hit.radius,arrival*2.9)
      if(age<reply+.26){
        assert(stars.visible)
        assert.equal(stars.material.uniforms.cold.value,opening<0)
        if(!reduced)assert(Math.max(Math.abs(point.x),Math.abs(point.y))<1)
      }
      if(age>=0 && age<arrival) assert(hit.frontRadius+ratio<offset.length()+1e-6)
      if(age>=arrival && age<reply){
        assert(hit.frontRadius+ratio>=offset.length()-1e-6)
        crossed=true
      }
      if(age>=reply) echoed=true
    }
    assert(crossed && echoed)
    assert.equal(impacts.length,1)
    assert.equal(bursts.length,1)
    assert(!rig.controlsLocked)
  }
})

test('Only the pulsar surface is solid, and the polar lobes outlive the star',()=>{
  for(const [aspect,reduced,speed] of [[.49,false,680],[16/9,false,680],[.49,false,2320],[16/9,true,680]]){
    const {rig,sky,impacts,bursts,tick,p}=setup(aspect,true,PULSAR)
    p.v=speed
    const view=sky.fractures[0], star=view.getObjectByName('pulsar')
    const loops=view.getObjectByName('magneticLoops'), jets=view.getObjectByName('polarJets')
    let traced=false, gathered=false, emitted=false, detached=false
    for(let i=0;i<1900;i++){
      const point=tick(1/30,reduced)
      const [hit]=impacts
      if(!hit){
        const system=rig.systems.find(s=>s.live && s.pulsar)
        if(system && !traced){
          const before=rig.position.clone(), starCenter=system.attractor.clone()
          const pole=new V(.34,1,.32).normalize().applyMatrix3(system.inverse.clone().transpose())
          rig.position.copy(starCenter).addScaledVector(pole,3*system.bodies[0].w).addScaledVector(rig.velocity,-1)
          close(rig.collide(2,2,0),2)
          rig.position.copy(before)
          traced=true
        }
        continue
      }
      if(!rig.shot) break
      assert(hit.pulsar && !hit.graze)
      assert(!view.children[0].visible)
      assert.equal(rig.controlsLocked,!reduced)
      if(!reduced) assert(Math.abs(point.x)<1 && Math.abs(point.y)<1)
      const age=hit.time-hit.burst
      if(age<0){
        assert(star.visible && !jets.visible)
        if(hit.exited && star.material.uniforms.pressure.value>.8){
          close(hit.burst-hit.exitTime,.56)
          assert.equal(loops.visible,!reduced)
          gathered=true
        }
      }else if(age<.22){
        assert.equal(jets.visible,!reduced)
        emitted=true
      }else if(age>1.86 && age<2.43){
        assert(!star.visible && !loops.visible)
        assert.equal(jets.visible,!reduced)
        detached=true
      }
    }
    assert(traced && gathered && emitted && detached)
    assert.equal(bursts.length,1)
    assert(!rig.controlsLocked)
  }
})

test('The disc is traversable and a swept hit on the shadow starts a separate orbit',()=>{
  const {rig,tick,impacts,bursts}=setup(16/9,false,BLACK_HOLE)
  tick()
  rig.distance=rig.next
  tick()
  const hole=rig.systems.find(s=>s.live && s.index===BLACK_HOLE)
  const r=hole.bodies[0].w
  rig.velocity.set(0,0,-1)
  rig.position.copy(hole.attractor).add(new V(1.3*r,0,6*r))
  close(rig.collide(12*r,200,.03),12*r)
  assert(hole.live && !rig.capture.active && !impacts.length)
  rig.position.x=hole.attractor.x
  close(rig.collide(12*r,200,.03),1.75*r)
  assert(!hole.live && rig.capture.active && !rig.shot)
  assert.equal(impacts[0].type,'blackHole')
  assert.equal(bursts.length,0)
  rig.reset()
  assert(!rig.capture.active && !rig.pass.horizon && !rig.controlsLocked)
})

test('Capture orbits in the disc, vanishes, rebounds once and returns control',()=>{
  for(const [aspect,hz,speed] of [[.49,30,680],[16/9,120,2320]]){
    const {rig,tick,p,bursts,impacts,sky}=setup(aspect,true,BLACK_HOLE)
    p.v=speed
    let paused=false,hidden=false,released=false,crossings=0,side=0
    const offset=new V()
    for(let i=0;i<23*hz;i++){
      const head=tick(1/hz)
      const hit=rig.pass.horizon
      if (!hit && impacts.length) break
      if (!hit) continue
      assert(!rig.shot && !rig.pass.clouds && rig.controlsLocked)
      assert.equal(rig.pass.descent,0)
      assert.equal(bursts.length,Number(hit.time>=hit.burst))
      if(rig.pass.meteorOpacity>.1) assert(Math.max(Math.abs(head.x),Math.abs(head.y))<1)
      offset.subVectors(rig.position,hit.center)
      if(hit.time>1 && hit.time<hit.spiral){
        assert(!sky.rocks.visible)
        const x=Math.sign(offset.dot(hit.tangent))
        if(side && x!==side) crossings++
        side=x
        if(!paused){
          const at=hit.time, where=rig.position.clone()
          p.running=false
          tick(.5)
          p.running=true
          close(hit.time,at)
          close(where.distanceTo(rig.position),0)
          paused=true
        }
      }
      if(hit.time>hit.burst-.55 && hit.time<hit.burst){
        close(offset.length(),0)
        close(rig.pass.meteorOpacity,0)
        hidden=true
      }
      if(hit.time>hit.burst+.35) {
        close(rig.pass.meteorOpacity,1)
        assert(offset.dot(hit.axis)>0)
        released=true
      }
    }
    assert(crossings>=18 && paused && hidden && released)
    assert.equal(impacts.length,1)
    assert.equal(bursts.length,1)
    assert(!rig.capture.active && !rig.controlsLocked && !rig.pass.horizon)
  }
})

test('Reduced motion resolves a black hole at contact without the orbital camera',()=>{
  const {rig,tick,impacts,bursts}=setup(16/9,false,BLACK_HOLE)
  for(let i=0;i<1500 && !bursts.length;i++){
    tick(1/30,true)
    assert(!rig.controlsLocked && !rig.pass.horizon)
  }
  assert.equal(impacts.length,1)
  assert.equal(bursts.length,1)
  assert.equal(bursts[0].type,'blackHole')
})

test('Inclined captures keep the meteor in portrait and never roll through a half-turn',()=>{
  for(const seed of [2,7,43,83,111,166]){
    const {rig,tick,p,camera,bursts}=setup(.43,false,BLACK_HOLE)
    rig.reset(seed)
    tick()
    rig.distance=rig.next
    tick()
    const hole=rig.systems.find(s=>s.live && s.index===BLACK_HOLE)
    p.yaw=seed*.106
    p.pitch=1.448*Math.sin(seed*.613)
    const level=Math.cos(p.pitch)
    const dir=new V(Math.sin(p.yaw)*level,Math.sin(p.pitch),-Math.cos(p.yaw)*level)
    rig.position.copy(hole.attractor).addScaledVector(dir,-2.68)
    rig.active=false
    const previous=camera.quaternion.clone()
    for(let i=0;i<30*(rig.capture.end+1);i++){
      const head=tick(1/30)
      if(rig.capture.active){
        assert(previous.angleTo(camera.quaternion)<.16)
        if(rig.pass.meteorOpacity>.1) assert(Math.max(Math.abs(head.x),Math.abs(head.y))<1)
      }
      previous.copy(camera.quaternion)
    }
    assert.equal(bursts[0].type,'blackHole')
    assert(!rig.capture.active)
  }
})

test('The accelerating spiral leaves a progressively longer ribbon through earlier head positions',()=>{
  for(const hz of [15,30,120]){
    const {rig,p,tick,camera}=setup(16/9,false,BLACK_HOLE)
    const meteor=new Meteor(), hero=new V(), history=[]
    const m={drive:1,fusion:1}
    let speed=0, length=0, checked=0, turns=0
    for(let i=0;i<20*hz;i++){
      tick(1/hz)
      const hit=rig.pass.horizon
      if(!hit) continue
      if(hit.time>hit.spiral) break
      meteor.update(camera,hero,p,m,false)
      history.push(rig.position.clone())
      if(hit.time<.65) continue
      const samples=meteor.samples
      const velocity=rig.position.distanceTo(history.at(-2))*hz
      const span=samples.reduce((d,s,j)=>j ? d+s.distanceTo(samples[j-1]) : 0,0)
      assert(velocity>speed && span>length)
      speed=velocity
      length=span
      const last=samples.length-1
      // Unwrap the ribbon in the actual tilted plane. Each point is
      // farther out and behind its neighbour, even after four turns.
      if(hit.time>hit.spiral-.1){
        const rel=new V(), plane=rig.position.clone().sub(hit.center)
        let radius=0, angle=0
        turns=0
        for(const sample of samples){
          rel.copy(plane).addScaledVector(sample,1/unit)
          const a=Math.atan2(rel.dot(hit.tangent),rel.dot(hit.radial))
          if(radius){
            const back=Math.atan2(Math.sin(angle-a),Math.cos(angle-a))
            assert(back>0 && back<.1)
            turns+=back/(2*Math.PI)
          }
          angle=a
          assert(rel.length()>radius)
          radius=rel.length()
        }
      }
      // Compare the rendered curve with actual prior frames in the world,
      // independently of the equation used to compute the flight.
      for(let frame=1;frame<hit.trailTime*hz;frame++){
        const index=last*frame/(hz*hit.trailTime), j=Math.floor(index)
        const point=new V().lerpVectors(samples[j],samples[j+1],index-j)
          .multiplyScalar(1/unit).add(rig.position)
        assert(point.distanceTo(history.at(-1-frame))<.002*hit.radius)
      }
      checked++
    }
    assert(checked>6*hz)
    assert(turns>4.5)
    assert(length>45*rig.capture.radius*unit)
    assert.equal(meteor.mesh.geometry.index.count,meteor.samples.length*6)
    rig.reset()
    tick(1/hz)
    meteor.update(camera,hero,p,m,false)
    assert.equal(meteor.u.spiral.value,0)
    assert.equal(meteor.mesh.geometry,meteor.flight.geometry)
    assert.equal(meteor.coords.count,2*(meteor.samples.length+1))
  }
})
