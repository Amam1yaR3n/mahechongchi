import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accountIds, accountSave, ownerKey, randomId } from '../src/account-save.js'
import { groups } from '../src/destruction.js'
import { awards, createProgress } from '../src/achievements.js'

const key = 'mahechongchi_destruction_v1'
const storage = () => {
  const data = new Map()
  return () => ({ getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) })
}
function account(initial = {}) {
  const data = { [ownerKey(randomId())]: '1', ...initial }
  return {
    data,
    getCloudStorage: async keys => keys?.length ? Object.fromEntries(keys.map(k => [k, data[k]])) : { ...data },
    setCloudStorage: async items => { Object.assign(data, items) },
  }
}
async function restored(sdk) {
  const p = open(sdk)
  await p.initialized
  return p
}
function open(sdk, local = storage(), session = storage()) {
  const updates = []
  const progress = createProgress({ load: () => sdk, local, session, update: (...args) => updates.push(args) })
  return { ...progress, latest: () => updates.at(-1) }
}

test('Each local player keeps independent counts over restarts, switches, reloads and offline fallback', async () => {
  const local = storage()
  const first = open(null, local)
  await first.initialized
  first.record({ type: 'turbine' })
  first.restart()
  first.selectPlayer(2)
  assert.deepEqual(first.counts(), {})
  first.record({ type: 'car' })
  await first.flush()
  const next = open({ ...account(), getCloudStorage() { throw Error('offline') } }, local)
  await next.initialized
  assert.deepEqual(next.counts(), { car: 1 })
  next.selectPlayer(1)
  assert.deepEqual(next.counts(), { turbine: 1 })
  next.selectPlayer(2)
  assert.deepEqual(next.counts(), { car: 1 })
})

test('Old part counters and malformed values never inflate totals or survive the next save', async () => {
  const sdk = account({ [key]: JSON.stringify({ counts: {
    blade: 6, mast: 2, rotor: 4, stack: 3, post: 5, eave: 17, turbine: 2, factory: 1, mill: 2,
    car: -1, tree: 1.5, boat: '12', rock: 1e30,
  } }) })
  const p = open(sdk)
  await p.initialized
  assert.deepEqual(p.counts(), { turbine: 2, factory: 3 })
  p.record({ type: 'car' })
  await p.flush()
  assert.deepEqual((await restored(sdk)).counts(), { turbine: 2, factory: 3, car: 1 })
  assert.equal(JSON.parse(sdk.data[key]).counts.blade, 6) // old baseline stays untouched
})

test('Separate cloud accounts, stale device and guest share no data and stats save without medals', async () => {
  const local = storage(), a = account(), b = account()
  const guest = open(null, local), one = open(a, local), other = open(b, local), stale = open(a, local)
  await Promise.all([guest.initialized, one.initialized, other.initialized, stale.initialized])
  guest.record({ type: 'tree' })
  await guest.flush()
  one.record({ type: 'whale' })
  one.selectPlayer(2)
  await one.flush()
  assert.equal(Object.keys(a.data).length, 2)
  stale.record({ type: 'whale' })
  await stale.flush()
  other.record({ type: 'rex' })
  await other.flush()
  for (const [sdk, expected] of [[a, { whale: 2 }], [b, { rex: 1 }], [null, { tree: 1 }]]) {
    const q = open(sdk, local)
    await q.initialized
    assert.deepEqual(q.counts(), expected)
    assert.equal(Boolean(q.latest()[3]), !sdk)
  }
})

test('A slow initial read and a stop during an active write retain both batches and medals', async () => {
  const read = Promise.withResolvers(), write = Promise.withResolvers(), started = Promise.withResolvers()
  const sdk = account({ [key]: JSON.stringify({ counts: { turbine: 4 } }) })
  const p = open({
    getCloudStorage: async keys => { await read.promise; return sdk.getCloudStorage(keys) },
    setCloudStorage: async items => { started.resolve(); await write.promise; await sdk.setCloudStorage(items) },
  })
  p.advance(45)
  p.record({ type: 'turbine' })
  p.restart()
  await p.flush()
  read.resolve()
  await started.promise
  p.record({ type: 'whale' })
  await p.flush()
  write.resolve()
  await p.initialized
  assert.deepEqual(p.counts(), { turbine: 5, whale: 1 })
  const next = await restored(sdk)
  assert.deepEqual(next.counts(), p.counts())
  assert.equal(next.latest()[0], 1)
})

test('Lost cloud acknowledgement does not double count a retry or lose later destruction', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const sdk = account()
  let attempts = 0
  const p = open({ ...sdk, async setCloudStorage(items) {
    await sdk.setCloudStorage(items)
    if (!attempts++) throw Error('ack lost')
  } })
  await p.initialized
  p.record({ type: 'turbine' })
  await p.flush()
  p.record({ type: 'turbine' })
  t.mock.timers.tick(2000)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual((await restored(sdk)).counts(), { turbine: 2 })
  assert.equal(p.latest()[1], '云端已同步')
})

test('Checkpoints batch continuous play, and a temporary player writes nothing', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const sdk = account()
  const p = open(sdk)
  await p.initialized
  for (let i = 0; i < 1000; i++) p.record({ type: 'tree' })
  await Promise.resolve()
  assert.equal(Object.keys(sdk.data).length, 1)
  t.mock.timers.tick(15000)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual((await restored(sdk)).counts(), { tree: 1000 })
  const debug = open(null, () => null)
  await debug.initialized
  debug.record({ type: 'car' })
  await debug.flush()
  assert.deepEqual(debug.counts(), { car: 1 })
  assert.equal(debug.latest()[1], '仅本次有效')
})

test('A new account gets a private ID. Offline increments and medals survive closing and replay only once', async () => {
  const sdk = account(), local = storage()
  delete sdk.data[ownerKey(accountIds(sdk.data)[0])]
  const p = open(sdk, local)
  await p.initialized
  assert.equal(accountIds(sdk.data).length, 1)
  p.disconnect()
  p.record({ type: 'turbine' })
  p.advance(awards[3].kmh)
  p.record({ type: 'tree' })
  await Promise.resolve() // no stop, pagehide or timer needed
  assert.equal(Object.keys(sdk.data).length, 1)
  const q = open(sdk, local)
  await q.initialized
  await q.refresh()
  await q.refresh()
  const r = await restored(sdk)
  assert.deepEqual(r.counts(), { turbine: 1, tree: 1 })
  assert.equal(r.latest()[0], 4)
})

test('A reload while offline resumes only the account verified in this tab and flushes on reconnect', async () => {
  const local = storage(), session = storage(), sdk = account()
  const p = open(sdk, local, session)
  await p.initialized
  p.record({ type: 'wheel' })
  await p.flush()
  const read = sdk.getCloudStorage
  sdk.getCloudStorage = async () => { throw Error('offline') }
  const q = open(sdk, local, session)
  await q.initialized
  q.disconnect()
  assert.deepEqual(q.counts(), { wheel: 1 })
  q.record({ type: 'wheel' })
  q.advance(45)
  await q.flush()
  const anonymous = open(sdk, local)
  await anonymous.initialized
  anonymous.disconnect()
  assert.deepEqual(anonymous.counts(), {})
  anonymous.record({ type: 'tree' })
  await anonymous.flush()
  sdk.getCloudStorage = read
  await q.refresh()
  await anonymous.refresh()
  const next = await restored(sdk)
  assert.deepEqual(next.counts(), { wheel: 2 })
  assert.equal(next.latest()[0], 1)
})

test('Failed cloud write survives page close. Account B never receives A’s queue or medals', async () => {
  const local = storage(), session = storage(), a = account(), b = account()
  let current = a, fail = true
  const sdk = {
    getCloudStorage: () => current.getCloudStorage([]),
    setCloudStorage: items => {
      if (fail) throw Error('network')
      return current.setCloudStorage(items)
    },
  }
  const p = open(sdk, local, session)
  await p.initialized
  p.record({ type: 'tree' })
  p.advance(45)
  await p.flush()
  assert.match(p.latest()[1], /已存本机/)
  p.disconnect()
  fail = false
  current = b
  const q = open(sdk, local, session)
  await q.initialized
  assert.deepEqual(q.counts(), {})
  assert.equal(q.latest()[0], 0)
  q.record({ type: 'car' })
  current = a
  await q.flush() // switch just before an upload
  assert.deepEqual(q.counts(), { tree: 1 })
  assert.deepEqual((await restored(a)).counts(), { tree: 1 })
  assert.equal((await restored(a)).latest()[0], 1)
  current = b
  await q.refresh()
  assert.deepEqual((await restored(b)).counts(), { car: 1 })
  assert.equal((await restored(b)).latest()[0], 0)
})

test('A lost acknowledgement followed by reload and many saves on another device never re-adds the same events', async () => {
  const local = storage(), sdk = account()
  const first = open({ ...sdk, async setCloudStorage(items) {
    await sdk.setCloudStorage(items)
    throw Error('lost response')
  } }, local)
  await first.initialized
  first.record({ type: 'tree' })
  await first.flush()
  first.disconnect()
  const other = await restored(sdk)
  for (let i = 0; i < 12; i++) {
    other.record({ type: 'tree' })
    await other.flush()
  }
  const next = open(sdk, local)
  await next.initialized
  assert.deepEqual(next.counts(), { tree: 13 })
  assert.deepEqual((await restored(sdk)).counts(), next.counts())
})

test('Concurrent devices keep independent counters, additive over the old cloud baseline', async () => {
  const sdk = account({ [key]: JSON.stringify({ counts: { tree: 10 } }) })
  const [a, b] = await Promise.all([restored(sdk), restored(sdk)])
  a.record({ type: 'tree' })
  b.record({ type: 'tree' })
  b.record({ type: 'car' })
  await Promise.all([a.flush(), b.flush()])
  await a.refresh()
  await b.refresh()
  assert.deepEqual(a.counts(), { tree: 12, car: 1 })
  assert.deepEqual(b.counts(), a.counts())
  assert.equal(Object.keys(sdk.data).length, 4)
})

test('A delayed upload routed to another account is ignored there and restored from the originating device', async () => {
  const a = account(), b = account(), local = storage()
  const p = open({ ...a, setCloudStorage: b.setCloudStorage }, local)
  await p.initialized
  p.record({ type: 'car' })
  p.advance(45)
  await p.flush()
  const other = await restored(b)
  assert.deepEqual(other.counts(), {})
  assert.equal(other.latest()[0], 0)
  const q = open(a, local)
  await q.initialized
  assert.deepEqual((await restored(a)).counts(), { car: 1 })
})

test('Local guest slots keep separate speed medals as well as destruction', async () => {
  const p = open(null)
  await p.initialized
  p.advance(awards[6].kmh)
  p.selectPlayer(2)
  assert.equal(p.latest()[0], 0)
  p.advance(45)
  p.selectPlayer(1)
  assert.equal(p.latest()[0], 7)
  p.selectPlayer(2)
  assert.equal(p.latest()[0], 1)
})

test('Page hide during a slow startup saves to the last verified account in this tab', async () => {
  const local = storage(), session = storage(), sdk = account()
  await open(sdk, local, session).initialized
  const wait = Promise.withResolvers()
  const p = open({ ...sdk, getCloudStorage: () => wait.promise }, local, session)
  p.record({ type: 'turbine' })
  p.advance(45)
  p.pagehide()
  const q = open(sdk, local, session)
  await q.initialized
  assert.deepEqual((await restored(sdk)).counts(), { turbine: 1 })
  assert.equal(q.latest()[0], 1)
  wait.resolve({ ...sdk.data })
  await p.initialized
  assert.deepEqual(p.counts(), q.counts())
})

test('Explicit logout invalidates the offline account and later login never imports guest progress', async () => {
  const local = storage(), session = storage(), sdk = account()
  let current = sdk
  const p = createProgress({ local, session, update() {}, load: () => current })
  await p.initialized
  p.record({ type: 'turbine' })
  current = { ...sdk, async getCloudStorage() { throw { type: 'not_logged_in' } } }
  await p.refresh()
  assert.deepEqual(p.counts(), {})
  p.record({ type: 'car' })
  await p.flush()
  const q = open({ ...sdk, async getCloudStorage() { throw Error('offline') } }, local, session)
  await q.initialized
  assert.deepEqual(q.counts(), { car: 1 })
  q.disconnect()
  current = sdk
  await p.refresh()
  assert.deepEqual((await restored(sdk)).counts(), { turbine: 1 })
})

test('All whole-object counts round trip together within the cloud key and value limits', async () => {
  const sdk = account(), owner = accountIds(sdk.data)[0]
  const counts = Object.fromEntries(groups.flatMap(([, labels]) =>
    Object.keys(labels).map(k => [k, Number.MAX_SAFE_INTEGER])))
  const a = accountSave(owner, storage()(), awards)
  a.merge(sdk.data)
  a.save(counts, awards.length)
  await a.upload(async items => {
    const [[name, value]] = Object.entries(items)
    assert.match(name, /^[a-zA-Z0-9_-]{1,128}$/)
    assert.ok(Buffer.byteLength(value) <= 1024)
    await sdk.setCloudStorage(items)
  })
  const q = await restored(sdk)
  assert.deepEqual(q.counts(), counts)
  assert.equal(q.latest()[0], awards.length)
})

test('Simultaneous first launches cannot replace the other device’s identity or strand offline progress', async () => {
  const sdk = account(), local = storage(), started = Promise.withResolvers(), resume = Promise.withResolvers()
  delete sdk.data[ownerKey(accountIds(sdk.data)[0])]
  const slow = open({ ...sdk, async setCloudStorage(items) {
    started.resolve()
    await resume.promise
    await sdk.setCloudStorage(items)
  } })
  await started.promise
  const fast = open(sdk, local)
  await fast.initialized
  fast.disconnect()
  fast.record({ type: 'car' })
  fast.advance(45)
  resume.resolve()
  await slow.initialized
  slow.record({ type: 'tree' })
  await slow.flush()
  const restarted = open(sdk, local)
  await restarted.initialized
  await restarted.refresh()
  const q = await restored(sdk)
  assert.deepEqual(q.counts(), { car: 1, tree: 1 })
  assert.equal(q.latest()[0], 1)
})

test('The dome counter appends to 60-slot saves and ordinary saves retain numeric JSON', async () => {
  const sdk=account(), owner=accountIds(sdk.data)[0], device=randomId()
  const key='mahechongchi_save_v2_'+owner+'_'+device
  const local=storage()(), previous=Array(61).fill(0)
  previous[0]=2
  previous[59]=13
  previous[60]=19
  sdk.data[key]=JSON.stringify(previous)
  local.setItem('mahechongchi.account.v2.'+owner,JSON.stringify({device}))
  const save=accountSave(owner,local,awards)
  save.merge(sdk.data)
  assert.deepEqual(save.counts(),{smoker:13,lavaArch:19})
  save.save({lavaDome:4})
  await save.upload(items=>sdk.setCloudStorage(items))
  assert.deepEqual(JSON.parse(sdk.data[key]),[...previous,4])
  assert.deepEqual((await restored(sdk)).counts(),{smoker:13,lavaArch:19,lavaDome:4})
})

for (const format of ['b32:!', 'b64:']) test('Oversized records preserve large integers and reject damaged '+format+' data', async () => {
  const sdk=account(),owner=accountIds(sdk.data)[0]
  const save=accountSave(owner,storage()(),awards)
  save.merge(sdk.data)
  const counts=Object.fromEntries(groups.flatMap(([,labels])=>Object.keys(labels))
    .map((key,i)=>[key,Number.MAX_SAFE_INTEGER-i*997]))
  if (format==='b32:!') {
    delete counts.pulsar
    delete counts.blackHole
    delete counts.binaryStars
    delete counts.ringPlanet
  }
  save.save(counts,3)
  await save.upload(items=>sdk.setCloudStorage(items))
  const key=Object.keys(sdk.data).find(k=>k.startsWith('mahechongchi_save_v2_'))
  assert(sdk.data[key].startsWith(format))
  assert(Buffer.byteLength(sdk.data[key])<=1024)
  assert.deepEqual((await restored(sdk)).counts(),counts)
  for(const bad of [sdk.data[key].slice(0,-1),sdk.data[key]+'0','b32:','b32:3.2!','b32:2..7','b32:1.vvvvvvvvvvv','b32:1.-7'])
    assert.throws(()=>save.merge({...sdk.data,[key]:bad}),/Invalid cloud record/)
})

test('A full dotted save retains the ox cart slot when the horse counter requires fixed-width words', async () => {
  const sdk=account(), owner=accountIds(sdk.data)[0], device=randomId()
  const local=storage()(), key='mahechongchi_save_v2_'+owner+'_'+device
  local.setItem('mahechongchi.account.v2.'+owner,JSON.stringify({device}))
  const max=Number.MAX_SAFE_INTEGER
  sdk.data[key]='b32:3.'+Array.from({length:84},(_,i)=>(max-i).toString(32)).join('.')
  const save=accountSave(owner,local,awards)
  save.merge(sdk.data)
  const old=save.counts()
  assert.equal(old.oxCart,max-83)
  assert.equal(old.horse,undefined)
  save.save({horse:max})
  await save.upload(items=>sdk.setCloudStorage(items))
  const packed=sdk.data[key]
  assert.match(packed,/^b32:~/)
  assert.equal(Buffer.byteLength(packed),7+86*11)
  assert.deepEqual((await restored(sdk)).counts(),{...old,horse:max})
  for(const bad of [packed.slice(0,-1),packed.slice(0,-11),packed+'!',packed.slice(0,7)+'vvvvvvvvvvv'+packed.slice(18)])
    assert.throws(()=>save.merge({...sdk.data,[key]:bad}),/Invalid cloud record/)
})

test('A 44-slot cloud record keeps its original totals when new varieties are added on the same browser', async () => {
  const local = storage(), sdk = account(), owner = accountIds(sdk.data)[0]
  const device = randomId(), cloudKey = 'mahechongchi_save_v2_' + owner + '_' + device
  const old = Array(45).fill(0)
  old[0] = 4
  old[11] = 3 // cars
  old[15] = 7 // small boats
  old[25] = 9 // long-necked dinosaurs
  old[32] = 23 // trees
  old[39] = 8 // rocks
  sdk.data[cloudKey] = JSON.stringify(old)
  local().setItem('mahechongchi.account.v2.' + owner, JSON.stringify({ device, mine: { tree: 23 } }))
  const p = open(sdk, local)
  await p.initialized
  const expected = { tree: 23, boat: 7, car: 3, rock: 8, sauropod: 9 }
  assert.deepEqual(p.counts(), expected)
  const maple = { type: 'tree', variety: 'maple' }
  p.record(maple)
  p.record(maple)
  p.record({ type: 'tree', variety: 'fir' })
  p.record({ type: 'tree', species: 'cycad', variety: 'bennettite' })
  p.record({ type: 'boat', tile: { age: 2 } })
  p.record({ type: 'car', taxi: true })
  p.record({ type: 'rock', tile: { age: 5 } })
  await p.flush()
  await p.refresh()
  const q = await restored(sdk)
  assert.deepEqual(q.counts(), { ...expected, maple: 1, fir: 1, bennettite: 1, skiff: 1, taxi: 1, lavaRock: 1 })
  assert.equal(q.latest()[0], 4)
})
