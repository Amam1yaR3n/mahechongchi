import test from 'node:test'
import assert from 'node:assert/strict'
import { observeViewport } from '../src/viewport.js'

const tick = () => new Promise(resolve => setImmediate(resolve))
const portrait = {
  viewport: { width: 390, height: 844 },
  safeArea: { top: 92, right: 0, bottom: 34, left: 0 },
  immersive: true, orientation: 'portrait',
}
const landscape = {
  viewport: { width: 844, height: 390 },
  safeArea: { top: 42, right: 20, bottom: 21, left: 59 },
  immersive: true, orientation: 'landscape',
}

function mount(t, sdk, userAgent = '') {
  const win = new EventTarget(), css = new Map(), sizes = []
  const style = {
    setProperty: (k, v) => css.set(k, v),
    removeProperty: k => css.delete(k),
  }
  Object.assign(win, { navigator: { userAgent }, document: { documentElement: { style } }, innerWidth: 375, innerHeight: 700, devicePixelRatio: 3 })
  const stop = observeViewport((w, h) => sizes.push([w, h]), win, async () => sdk)
  t.after(stop)
  return {
    sizes, css, win,
    resize(width, height) {
      win.innerWidth = width
      win.innerHeight = height
      win.dispatchEvent(new Event('resize'))
    },
  }
}

test('Toy watches before requesting immersive auto and uses confirmed CSS pixels including safe-area-only changes', async t => {
  const calls = []
  let notify
  const { sizes, css, resize } = mount(t, {
    isSupport: async () => true,
    onContainerChange(fn) { calls.push('watch'); notify = fn; fn(portrait); return () => {} },
    async setContainerMode(mode) { calls.push(mode) },
  })
  await tick()
  assert.deepEqual(calls, ['watch', { orientation: 'auto', immersive: true }])
  assert.deepEqual(sizes, [[375, 700], [390, 844]])
  assert.equal(css.get('--safe-top'), '92px')
  notify(landscape)
  resize(800, 360)
  assert.deepEqual(sizes.at(-1), [844, 390])
  assert.equal(css.get('--view-w'), '844px')
  assert.equal(css.get('--view-h'), '390px')
  assert.equal(css.get('--safe-left'), '59px')
  assert.equal(css.get('--safe-right'), '20px')
  notify({ ...landscape, safeArea: { ...landscape.safeArea, bottom: 0 } })
  assert.equal(css.get('--safe-bottom'), '0px')
  assert.equal(sizes.length, 3)
})

test('Web and unsupported methods use browser resize without setting SDK overrides', async t => {
  let attempts = 0
  for (const sdk of [undefined, {
    isSupport: async () => false,
    getContainerState() { attempts++ }, onContainerChange() { attempts++ }, setContainerMode() { attempts++ },
  }]) {
    const { resize, css, sizes } = mount(t, sdk)
    await tick()
    resize(740, 360)
    assert.deepEqual(sizes, [[375, 700], [740, 360]])
    assert.equal(css.size, 0)
  }
  assert.equal(attempts, 0)
})

test('Native changes win over stale reads, denied requests and invalid transient sizes', async t => {
  let notify, finish
  const { sizes, css } = mount(t, {
    onContainerChange(fn) { notify = fn; return () => {} },
    getContainerState() { return new Promise(resolve => { finish = resolve }) },
    async setContainerMode() { throw Error('unsupported') },
  })
  await tick()
  notify(landscape)
  finish(portrait)
  notify({ ...portrait, viewport: { width: 0, height: 0 } })
  notify({ ...portrait, safeArea: { ...portrait.safeArea, top: NaN } })
  await tick()
  assert.deepEqual(sizes, [[375, 700], [844, 390]])
  assert.equal(css.get('--safe-left'), '59px')
})

test('One-shot clients re-read after resize, and fall back to the browser after an error', async t => {
  let state = portrait
  const { sizes, resize, css } = mount(t, {
    async getContainerState() {
      if (!state) throw Error('unsupported')
      return state
    },
  })
  await tick()
  state = landscape
  resize(810, 372)
  await tick()
  assert.deepEqual(sizes.at(-1), [844, 390])
  state = null
  resize(350, 760)
  await tick()
  assert.deepEqual(sizes.at(-1), [350, 760])
  assert.equal(css.size, 0)
})

test('A restored page resubscribes once and ignores callbacks from the old page', async t => {
  const callbacks = []
  let count = 0
  const { sizes, win } = mount(t, {
    onContainerChange(fn) { callbacks.push(fn); return () => count++ },
  })
  await tick()
  callbacks[0](portrait)
  win.dispatchEvent(new Event('pagehide'))
  assert.equal(count, 1)
  win.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
  await tick()
  assert.equal(callbacks.length, 2)
  callbacks[1](landscape)
  callbacks[0](portrait)
  assert.deepEqual(sizes.at(-1), [844, 390])
})

test('Toy uses the current viewport for the capsule row without changing the SDK guide or canvas', async t => {
  let notify
  const { css, sizes } = mount(t, {
    isSupport: async () => true,
    onContainerChange(fn) { notify = fn; return () => {} },
  })
  await tick()
  // The bridge may confirm App support well before the first snapshot.
  assert.equal(css.get('--toy-bar'), 'var(--portrait-bar)')
  assert.equal(css.has('--safe-top'), false)
  const safeArea = { top: 0, right: 0, bottom: 0, left: 0 }
  notify({ deviceType: 'phone', viewport: { width: 375, height: 774 }, safeArea })
  assert.equal(css.get('--safe-top'), '0px')
  assert.equal(css.get('--safe-bottom'), '0px')
  assert.deepEqual(sizes.at(-1), [375, 774])
  notify({ deviceType: 'phone', viewport: { width: 834, height: 375 }, safeArea })
  assert.equal(css.get('--toy-bar'), '43px')
  assert.deepEqual(sizes.at(-1), [834, 375])
  notify({ ...landscape, deviceType: 'tablet' })
  assert.equal(css.get('--safe-left'), '59px')
  assert.equal(css.get('--toy-bar'), '43px')
  notify({ ...landscape, deviceType: 'desktop' })
  assert.equal(css.has('--toy-bar'), false)
})

test('Only confirmed immersive mode reclaims the author row, even without a resize', async t => {
  let notify
  const { css, sizes, win } = mount(t, {
    onContainerChange(fn) { notify = fn; return () => {} },
    async setContainerMode() {},
  })
  await tick()
  assert.equal(css.has('--era-rise'), false)
  for (const state of [portrait, landscape]) {
    notify({ ...state, immersive: false })
    const before = sizes.length
    assert.equal(css.has('--era-rise'), false)
    notify(state)
    assert.equal(css.get('--era-rise'), '42px')
    assert.equal(css.get('--safe-top'), state.safeArea.top + 'px')
    notify({ ...state, immersive: undefined })
    assert.equal(css.has('--era-rise'), false)
    assert.equal(sizes.length, before)
  }
  notify({ ...landscape, deviceType: 'desktop' })
  assert.equal(css.has('--era-rise'), false)
  notify(landscape)
  win.dispatchEvent(new Event('pagehide'))
  win.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
  assert.equal(css.has('--era-rise'), false)
})

test('Older Bilibili App browsers still move both top corners on rotation without the SDK', async t => {
  const { css, resize, sizes } = mount(t, null, 'Mozilla/5.0 BiliApp/1.0')
  await tick()
  assert.equal(css.get('--toy-bar'), 'var(--portrait-bar)')
  resize(812, 375)
  assert.equal(css.get('--toy-bar'), '43px')
  assert.deepEqual(sizes.at(-1), [812, 375])
  assert.equal(css.has('--view-w'), false)
  assert.equal(css.has('--safe-bottom'), false)
})
