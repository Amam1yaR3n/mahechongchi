import { test } from 'node:test'
import assert from 'node:assert/strict'
import { awards, createProgress } from '../src/achievements.js'
import { pace, SPACE, LIGHT, epochs, progressAt, advanceJourney, JOURNEY } from '../src/rules.js'
import { ownerKey } from '../src/account-save.js'
import { medal } from '../src/medals.js'

function memory() {
  const store = new Map()
  return () => ({ getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) })
}
function play(load = async () => null, local = memory()) {
  const opened = [], reports = []
  const progress = createProgress({
    unlock: i => opened.push(i),
    update: (count, status) => reports.push([count, status]),
    load, local,
  })
  return { ...progress, opened, reports }
}
const identity = { [ownerKey('a'.repeat(32))]: '1' }
const medalWrites = writes => writes.map(items => {
  assert.equal(Object.keys(items).length, 1)
  assert.match(Object.keys(items)[0], /^mahechongchi_save_v2_/)
  return JSON.parse(Object.values(items)[0])[0]
})
const ids = awards.map((_, i) => i)
const flags = (from, to) => Object.fromEntries(awards.slice(from, to).map(a => [a.key, '1']))

test('The renamed light-speed medal keeps earlier local and Toy progress without replay', async () => {
  assert.equal(awards[8].title, '马赫冲驰')
  const current = 'mahechongchi.speed.v1'
  const store = new Map()
  const local = () => ({
    getItem: k => k !== current && k.endsWith('.speed.v1') ? '9' : store.get(k),
    setItem: (k, v) => store.set(k, v),
  })
  const guest = play(undefined, local)
  await guest.initialized
  guest.advance(awards[8].kmh)
  assert.deepEqual(guest.opened, [])
  assert.deepEqual([...store], [[current, '9']])

  const writes = []
  const signedIn = play(async () => ({
    getCloudStorage: async () => ({ ...identity, zhuguang_speed_v1_4: '1' }),
    setCloudStorage: async data => writes.push(data),
  }), local)
  await signedIn.initialized
  assert.deepEqual(writes, []) // the previous cloud baseline is read-only
  assert.equal(signedIn.reports.at(-1)[0], 4)
  signedIn.advance(awards[4].kmh)
  assert.deepEqual(signedIn.opened, [4])
})

test('Sixteen distinct medals unlock only once at the exact displayed speed thresholds', async () => {
  const p = play()
  await p.initialized
  assert.equal(awards.length, 16)
  assert.equal(new Set(ids.map(medal)).size, 16)
  assert.equal(new Set(awards.map(a => a.key)).size, 16)
  assert.deepEqual(awards.filter(a => a.gold).map(a => a.kmh), [pace(LIGHT).kmh, pace(SPACE).kmh])
  for (const [i, a] of awards.entries()) {
    p.advance(a.kmh - .1)
    assert.equal(p.opened.length, i)
    p.advance(a.kmh)
    p.advance(a.kmh)
    assert.deepEqual(p.opened, ids.slice(0, i + 1))
  }
  p.advance(0)
  p.advance(pace(SPACE + 100).kmh)
  assert.deepEqual(p.opened, ids)
})

test('All three modes complete the same collection in order, including on a slow frame', async () => {
  for (const rate of [1, 12, 24]) {
    const p = play()
    await p.initialized
    let journey = 0
    for (const [age, e] of epochs.slice(0, 7).entries()) {
      for (; journey < e.end; journey = advanceJourney(journey, .065, rate)) {
        const { game } = progressAt(journey)
        p.advance(pace(game, age).kmh)
      }
      assert.deepEqual(p.opened, ids.slice(0, 10 + age))
    }
    p.advance(pace(progressAt(JOURNEY).game).kmh)
    assert.deepEqual(p.opened, ids)
  }
})

test('Refresh, unavailable SDK, and rejected cloud reads fall back to the local record', async () => {
  const local = memory()
  const p = play(undefined, local)
  await p.initialized
  p.advance(pace(LIGHT).kmh)
  for (const load of [async () => null, async () => { throw Error('offline') },
    async () => ({ getCloudStorage() {}, setCloudStorage() {}, isSupport: async () => false })]) {
    const q = play(load, local)
    await q.initialized
    q.advance(pace(LIGHT).kmh)
    assert.deepEqual(q.opened, [])
    assert.deepEqual(q.reports.at(-1), [9, '本机存档'])
  }
})

test('No local storage still allows in-memory progression', async () => {
  const p = play(undefined, () => { throw Error('Storage unavailable') })
  await p.initialized
  p.advance(45)
  p.advance(45)
  assert.deepEqual(p.opened, [0])
  assert.deepEqual(p.reports.at(-1), [1, '仅本次有效'])
})

test('Delayed Toy read filters old medals and flushes a stop during startup without importing guest data', async () => {
  const local = memory()
  const guest = play(undefined, local)
  await guest.initialized
  guest.advance(pace(SPACE).kmh)
  let resolveRead
  const pending = new Promise(resolve => { resolveRead = resolve }), writes = []
  const p = play(async () => ({
    isSupport: async () => true,
    getCloudStorage: () => pending,
    setCloudStorage: async data => writes.push(data),
  }), local)
  p.advance(awards[5].kmh)
  await p.flush()
  assert.equal(p.opened.length, 0)
  resolveRead({ ...identity, ...flags(0, 4) })
  await p.initialized
  assert.deepEqual(p.opened, [4, 5])
  assert.deepEqual(medalWrites(writes), [6])
})

test('Cloud saves use four incremental batches. A second device restores without replay', async () => {
  const data = { ...identity }, writes = []
  const load = async () => ({
    getCloudStorage: async () => data,
    setCloudStorage: async items => { writes.push(items); Object.assign(data, items) },
  })
  const p = play(load)
  await p.initialized
  for (const a of awards) {
    p.advance(a.kmh)
    await new Promise(resolve => setImmediate(resolve))
  }
  await p.flush()
  assert.deepEqual(medalWrites(writes), [4, 8, 12, 16])
  const q = play(load)
  await q.initialized
  q.advance(pace(SPACE).kmh)
  assert.deepEqual(q.opened, [])
  assert.deepEqual(q.reports.at(-1), [16, '云端已同步'])
})

test('A failed write backs off before retrying, preserving new unlocks', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const writes = []
  const p = play(async () => ({
    getCloudStorage: async () => identity,
    setCloudStorage: async data => {
      writes.push(data)
      if (writes.length === 1) throw Error('rate limited')
    },
  }))
  await p.initialized
  p.advance(45)
  await p.flush()
  p.advance(1235)
  await p.flush()
  t.mock.timers.tick(1999)
  assert.deepEqual(medalWrites(writes), [1])
  t.mock.timers.tick(1)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(medalWrites(writes), [1, 2])
  assert.deepEqual(p.reports.at(-1), [2, '云端已同步'])
})

test('Restart before the first read resolves keeps the record without stale notifications', async () => {
  const p = play()
  p.advance(45)
  p.restart()
  await p.initialized
  assert.deepEqual(p.reports.at(-1), [1, '本机存档'])
  assert.deepEqual(p.opened, [])
  p.advance(1235)
  assert.deepEqual(p.opened, [1])
})

test('Toy quota errors surface a message and defer saves for at least ten seconds', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let attempts = 0
  const p = play(async () => ({
    getCloudStorage: async () => identity,
    setCloudStorage: async () => { if (++attempts === 1) throw { code: 307044 } },
  }))
  await p.initialized
  p.advance(45)
  await p.flush()
  assert.match(p.reports.at(-1)[1], /请求过多/)
  t.mock.timers.tick(9999)
  await p.flush()
  assert.equal(attempts, 1)
  t.mock.timers.tick(1)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(attempts, 2)
  assert.deepEqual(p.reports.at(-1), [1, '云端已同步'])
})
