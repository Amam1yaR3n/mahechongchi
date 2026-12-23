import { loadToy, bounded } from './toy.js'

const sides = ['top', 'right', 'bottom', 'left']

function validState(state) {
  const { width, height } = state?.viewport ?? {}
  const area = state?.safeArea
  return Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0 &&
    sides.every(side => Number.isFinite(area?.[side]) && area[side] >= 0) &&
    area.left + area.right < width && area.top + area.bottom < height
}

async function supports(sdk, name) {
  if (typeof sdk?.[name] !== 'function') return false
  try {
    return !sdk.isSupport || await bounded(sdk.isSupport(name))
  } catch { return false }
}

// Render immediately with browser metrics. Only a real container snapshot may
// replace them. In particular, a resolved mode request says nothing about size.
export function observeViewport(resize, win = window, load = loadToy) {
  const style = win.document.documentElement.style
  // Older App WebViews can display the native capsules before the bridge
  // answers, or without exposing any of the three container methods.
  let app = /BiliApp|bili-universal|\bbilibili\b/i.test(win.navigator?.userAgent ?? '')
  let width, height, container, off, read, session = 0, revision = 0

  function layout(state) {
    container = state
    const w = state?.viewport.width ?? Math.max(1, win.innerWidth)
    const h = state?.viewport.height ?? Math.max(1, win.innerHeight)
    // Both capsules end around 43 CSS px below the status area. Keep the
    // SDK values intact so the debug guide reports the original insets.
    const mobileToy = state ? state.deviceType !== 'desktop' : app
    if (mobileToy) {
      style.setProperty('--toy-bar', w > h ? '43px' : 'var(--portrait-bar)')
    } else {
      style.removeProperty('--toy-bar')
    }
    // The observed immersive UI drops the author pill on the left. Only
    // reclaim that row on confirmation, including mode-only changes.
    if (mobileToy && state?.immersive === true) style.setProperty('--era-rise', '42px')
    else style.removeProperty('--era-rise')
    for (const side of sides) {
      if (state) style.setProperty('--safe-' + side, state.safeArea[side] + 'px')
      else style.removeProperty('--safe-' + side)
    }
    // On Web, let CSS follow the viewport independently. A previous fixed
    // width in normal flow can keep mobile browsers zoomed out on rotation.
    if (state) {
      style.setProperty('--view-w', w + 'px')
      style.setProperty('--view-h', h + 'px')
    } else {
      style.removeProperty('--view-w')
      style.removeProperty('--view-h')
    }
    if (width === w && height === h) return
    width = w
    height = h
    resize(w, h)
  }

  function browserResize() {
    if (!container) layout()
    // Older clients may expose only the one-shot API. The WebView resize
    // and the native change notification can arrive in either order.
    if (!off || width !== win.innerWidth || height !== win.innerHeight) read?.()
  }

  async function connect() {
    const id = ++session
    let sdk
    try { sdk = await load() } catch { return }
    const [watch, get, set] = await Promise.all(
      ['onContainerChange', 'getContainerState', 'setContainerMode'].map(name => supports(sdk, name)))
    if (id !== session) return
    if (!app && sdk?.isSupport && (watch || get)) {
      app = true
      layout()
    }
    function accept(state) {
      if (id !== session || !validState(state)) return
      revision++
      layout(state)
    }
    if (watch) {
      try { off = sdk.onContainerChange(accept) } catch {}
    }
    if (get) {
      read = async () => {
        const before = ++revision
        try {
          const state = await bounded(sdk.getContainerState())
          if (before === revision) accept(state)
        } catch {
          if (id === session && before === revision && !off) layout()
        }
      }
      if (!container) read()
    }
    if (set && (off || read)) {
      try {
        // Phone landscape requires immersive mode in the same request.
        await bounded(sdk.setContainerMode({ orientation: 'auto', immersive: true }))
        if (id === session && !off) read()
      } catch {} // Keep following actual state even if mode changes are denied.
    }
  }

  function hide() {
    session++
    revision++
    read = null
    try { off?.() } catch {}
    off = null
    container = null
  }
  function show(event) {
    if (event.persisted) {
      layout()
      connect()
    }
  }
  win.addEventListener('resize', browserResize)
  win.addEventListener('pagehide', hide)
  win.addEventListener('pageshow', show)
  layout()
  connect()
  return () => {
    hide()
    win.removeEventListener('resize', browserResize)
    win.removeEventListener('pagehide', hide)
    win.removeEventListener('pageshow', show)
  }
}
