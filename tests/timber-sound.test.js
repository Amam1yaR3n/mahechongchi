import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './audio-context.js'

test('The four timber cues each have three distinct, trimmed takes', t => {
  const { sound } = setup(t)
  for (const [name,ms] of Object.entries({tiles:510,doors:540,hit:700,collapse:930})) {
    const bank = sound.timber[name]
    assert.equal(bank.length,3)
    for (const [i,clip] of bank.entries()) {
      const a = clip.getChannelData(0)
      assert.equal(clip.sampleRate,20000)
      assert.equal(a.length,ms*20)
      assert.equal(a[0],0)
      assert.equal(a.at(-1),0)
      assert.ok(a.slice(0,1000).some(x=>Math.abs(x)>.02),name)
      assert.ok(Math.max(...a.map(Math.abs))<.65,name)
      for (const other of bank.slice(0,i)) assert.notDeepEqual(a,other.getChannelData(0))
    }
  }
})

test('Roof and door cues stay independent. Repeated roofs soften, then recover', t => {
  const {sound,plays,p,motion} = setup(t)
  sound.ctx.createStereoPanner = () => ({ pan:{}, connect() {} })
  p.age=2
  const tick = time => {
    sound.ctx.currentTime=time
    sound.update(p,motion,false,'city')
  }
  const wave = (time,kind,side) => {
    sound.ctx.currentTime=time
    sound.onPressureBreak(kind,12,side)
    tick(time)
    return plays.at(-1)
  }
  const first=wave(0,'tiles',-12)
  const door=wave(.1,'timber',12)
  const roof=wave(.2,'tiles',-12)
  const collapse=wave(.3,'timberCollapse',12)
  assert.ok(sound.timber.tiles.includes(first.buffer) && sound.timber.tiles.includes(roof.buffer))
  assert.notEqual(roof.buffer,first.buffer)
  assert.ok(roof.output.gain.value<first.output.gain.value)
  assert.ok(first.output.output.pan.value<0 && door.output.output.pan.value>0)
  assert.ok(sound.timber.doors.includes(door.buffer) && sound.timber.collapse.includes(collapse.buffer))
  assert.ok(sound.waterSteps.gain.target.value<1)
  tick(.9)
  assert.equal(sound.waterSteps.gain.target.value,1)
  assert.equal(wave(1,'tiles',-12).output.gain.value,first.output.gain.value)
  assert.equal(plays.length,5)
})

test('Direct timber hits survive simultaneous pressure and clear on mute and restart', t => {
  const {sound,plays,p,motion} = setup(t)
  p.age=2
  sound.onPressureBreak('tiles',40,-5)
  sound.onPressureBreak('timberCollapse',30,8)
  sound.materialHit('timberHit',42)
  sound.update(p,motion,false,'city')
  assert.equal(plays.length,3)
  for (const k of ['hit','tiles','collapse'])
    assert.equal(plays.filter(src=>sound.timber[k].includes(src.buffer)).length,1)
  for (let i=0;i<12;i++) sound.onPressureBreak('timber',30,12)
  sound.toggle()
  sound.materialHit('timberHit',42)
  sound.onPressureBreak('tiles',20,4)
  sound.toggle()
  sound.ctx.currentTime=.16
  sound.update(p,motion,false,'city')
  assert.equal(plays.length,3)
  assert.ok(plays.every(src=>src.stoppedAt!=null))
  assert.equal(sound.waterSteps.gain.target.value,1)
  sound.materialHit('tiles',30)
  sound.onPressureBreak('timberCollapse',24,-10)
  sound.idle(true)
  sound.ctx.currentTime=1
  sound.update(p,motion,false,'city')
  assert.equal(plays.length,4)
  assert.ok(plays.at(-1).stoppedAt!=null)
})
