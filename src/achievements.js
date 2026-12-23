import { loadToy, bounded } from './toy.js'
// All awards form a prefix. Only the highest reached threshold matters.
import { accountIds, chooseAccount, accountSave, ownerKey, sessionKey, randomId, validId, parse } from './account-save.js'
import { createTally, readCounts, sumCounts } from './destruction.js'
import { MACH_KMH, LIGHT_KMH } from './rules.js'

export const awards = [
  [45, '45 km/h', '博尔特，借过', '人类最快的男人，已经在你身后了。'],
  [MACH_KMH, '1 马赫', '突破音障', '你的脚步声，第一次没能跟上你。'],
  [4 * MACH_KMH, '4 马赫', '让子弹再飞一会儿', '反正它也追不上你了。'],
  [24 * MACH_KMH, '24 马赫', '低空卫星', '你已经跑赢了国际空间站。'],
  [100 * MACH_KMH, '100 马赫', '地球，跑快点', '你比地球绕太阳公转还要快。'],
  [1000 * MACH_KMH, '1,000 马赫', '人类科技的尽头', '人类造过最快的探测器，也被你甩在身后。'],
  [LIGHT_KMH * .01, '1% 光速', '马拉松？', '一秒钟，你能跑完 71 场马拉松。'],
  [LIGHT_KMH * .15, '15% 光速', '世界有点小', '绕地球一圈，已经用不了一秒。'],
  [LIGHT_KMH, '100% 光速', '马赫冲驰', '你追了一路的光，终于与你并肩。', true],
  [2 * LIGHT_KMH, '2 倍光速', '我没抢跑', '你已经冲过终点，人们才看见你起跑。'],
  [4 * LIGHT_KMH, '4 倍光速', '去趟月球', '眨一下眼睛，你就到了。'],
  [8 * LIGHT_KMH, '8 倍光速', '昨日之雪', '你接住了一片二十万年前的雪。'],
  [16 * LIGHT_KMH, '16 倍光速', '请勿投喂', '现在和你一起奔跑的，是恐龙。'],
  [32 * LIGHT_KMH, '32 倍光速', '世界尚未分离', '七大洲还紧紧相拥，大西洋尚未诞生。'],
  [64 * LIGHT_KMH, '64 倍光速', '故乡，初次见面', '你认得地球，地球还不认得你。'],
  [100 * LIGHT_KMH, '100 倍光速', '光，借过', '从太阳到地球，光需要八分多钟。你只要五秒。', true],
].map(([kmh, speed, title, story, gold = false], i) =>
  ({ kmh, speed, title, story, gold, phase: i >> 2, key: 'mahechongchi_speed_v1_' + (i + 1) }))

const localKey = 'mahechongchi.speed.v1'
const localBreaks = 'mahechongchi.destruction.v1'
const profilesKey = localBreaks + '.players'

// Guest slots have no verified owner. Their contents never enter an account.
function guestSave(storage, id) {
  let players, medals = 0, counts = {}, pending = {}, localOK = false
  try {
    if (storage) {
      const [current, size] = (storage.getItem(profilesKey) || '').split(',').map(Number)
      players = Number.isInteger(current) && Number.isInteger(size) && current >= 1 && current <= size && size <= 1000
        ? { current, size } : { current: 1, size: 1 }
      if (id) {
        players = { current: id, size: Math.max(players.size, id) }
        storage.setItem(profilesKey, id + ',' + players.size)
      }
    }
  } catch (error) { if (id) throw error }
  const suffix = players?.current > 1 ? '.' + players.current : ''
  const statsKey = localBreaks + suffix, speedKey = localKey + suffix
  function save(delta, earned = 0) {
    medals = Math.max(medals, earned)
    localOK = false
    if (delta) pending = sumCounts(pending, delta)
    try {
      if (!storage) throw Error('No storage')
      const previous = Number(storage.getItem(speedKey))
      const restored = previous || (!suffix && Number(storage.getItem('zhuguang.speed.v1')))
      if (Number.isInteger(restored) && restored > medals && restored <= awards.length) medals = restored
      if (medals && medals !== previous) storage.setItem(speedKey, String(medals))
      const raw = readCounts(parse(storage.getItem(statsKey)).counts)
      counts = raw
      if (Object.keys(pending).length) {
        const next = sumCounts(raw, pending)
        storage.setItem(statsKey, JSON.stringify({ counts: next }))
        counts = next
        pending = {}
      }
      localOK = true
    } catch {} // Retain unsaved increments even if the browser rejects a write.
  }
  save()
  return {
    players, save, counts: () => sumCounts(counts, pending),
    get localOK() { return localOK },
    get medals() { return medals },
  }
}

async function readCloud(sdk) {
  if (!sdk?.getCloudStorage || !sdk.setCloudStorage) return
  if (sdk.isSupport) {
    const supported = await bounded(Promise.all(['getCloudStorage', 'setCloudStorage'].map(k => sdk.isSupport(k))))
    if (!supported.every(Boolean)) return
  }
  // An empty key list returns all private values, including other devices.
  let data = await bounded(sdk.getCloudStorage([]))
  let ids = accountIds(data)
  if (!ids.length) {
    await bounded(sdk.setCloudStorage({ [ownerKey(randomId())]: '1' }))
    data = await bounded(sdk.getCloudStorage([]))
    ids = accountIds(data)
  }
  if (!ids.length) throw Error('Cannot verify Toy account')
  return { ids, data }
}

export function createProgress({
  unlock, update, load = loadToy, local = () => window.localStorage, session = () => window.sessionStorage,
}) {
  let storage, tab
  try { storage = local() } catch {}
  try { tab = session() } catch {}
  let player, sdk, watched, reached = 0, quietThrough = 0
  let checkpoint, retry, failures = 0, busy, requested = false, verifyAgain = false, offline = false
  let message = '读取存档中'
  // Coalesce all the impacts in one simulation frame into a local write.
  const tally = createTally(() => queueMicrotask(persist))
  const counts = () => sumCounts(player?.counts() ?? {}, tally.counts())
  function report(status) {
    message = status
    update(player?.medals ?? 0, status, counts(), player?.players)
  }
  function localStatus() {
    if (!player.localOK) return '仅本次有效'
    return player.owner ? '已存本机，等待同步' : '本机存档'
  }
  function persist() {
    if (!player || (!tally.dirty && reached <= player.medals)) return
    const previous = player.medals
    player.save(tally.dirty ? tally.take() : undefined, reached)
    for (let i = Math.max(previous, quietThrough); i < player.medals; i++) unlock?.(i)
    if (player.owner && !checkpoint && !retry && !offline) {
      checkpoint = setTimeout(flush, 15000)
      checkpoint.unref?.()
    }
  }
  function remember(owner) {
    try {
      if (owner) tab?.setItem(sessionKey, owner)
      else tab?.removeItem(sessionKey)
    } catch {}
  }
  function sessionOwner() {
    try {
      const owner = tab?.getItem(sessionKey)
      if (validId(owner)) return owner
    } catch {}
  }
  function change(next) {
    clearTimeout(checkpoint)
    checkpoint = null
    if (player) reached = quietThrough = 0
    player = next
    remember(player.owner)
  }
  function resumeLocal() {
    // Only resume an offline account verified in this tab. A browser-wide
    // "last user" could belong to someone else on a shared device.
    if (!player) {
      const owner = sessionOwner()
      if (owner) {
        change(accountSave(owner, storage, awards))
        player.save()
      } else change(guestSave(storage))
    }
    persist()
  }
  function selectPlayer(id) {
    if (!player?.players || !Number.isInteger(id) || id < 1 || id > player.players.size + 1 || id > 1000) return
    persist()
    if (!player.localOK) return report('切换失败，仍使用原记录')
    try {
      change(guestSave(storage, id))
      report(localStatus())
    } catch {
      report('切换失败，仍使用原记录')
    }
  }
  function stopRetry() {
    clearTimeout(retry)
    retry = null
  }
  function defer(error) {
    const limited = error?.code === 307044
    const delay = Math.min(60000, (limited ? 10000 : 2000) * 2 ** Math.min(failures++, 5))
    report(!player.owner ? localStatus() : !player.localOK ? '本机写入失败，等待重试'
      : limited ? '请求过多，已存本机，稍后重试' : '已存本机，等待重试')
    if (offline) return
    stopRetry()
    retry = setTimeout(() => {
      retry = null
      refresh()
    }, delay)
    retry.unref?.()
  }
  function observeClose() {
    if (!sdk?.onPageClose || watched === sdk) return
    const current = watched = sdk
    Promise.resolve().then(async () => {
      if (!current.isSupport || await current.isSupport('onPageClose')) current.onPageClose(flush)
    }).catch(() => {})
  }
  async function sync() {
    try {
      sdk = await bounded(load())
      const cloud = await readCloud(sdk)
      // Credit impacts during verification to the original account, even if
      // the platform switched accounts while the request was in flight.
      persist()
      if (!cloud) {
        if (player?.owner || (!player && sessionOwner())) throw Error('Cloud storage unavailable')
        if (!player) change(guestSave(storage))
        persist()
        report(localStatus())
        return
      }
      observeClose()
      const owner = chooseAccount(cloud.ids, storage, player?.owner ?? sessionOwner())
      if (player?.owner !== owner) change(accountSave(owner, storage, awards))
      player.merge(cloud.data)
      persist()
      if (offline) return report(localStatus())
      if (player.dirty) {
        report('正在同步')
        await player.upload(items => bounded(sdk.setCloudStorage(items)))
      }
      failures = 0
      report(player.dirty ? localStatus() : '云端已同步')
    } catch (error) {
      persist()
      if (error?.type === 'not_logged_in' || error?.code === -101) {
        if (!player || player.owner) change(guestSave(storage))
        persist()
        report(localStatus())
        return
      }
      resumeLocal()
      defer(error)
    }
  }
  async function serializedSync() {
    // Serialize initialization and uploads between same-origin tabs. Some
    // web views expose Web Locks but deny requests in embedded pages.
    let started = false
    try {
      const locks = globalThis.window?.navigator.locks
      if (locks) return await locks.request('mahechongchi.sync.v2', () => {
        started = true
        return sync()
      })
    } catch (error) {
      if (started) throw error
    }
    return sync()
  }
  function run(verify) {
    if (busy) {
      requested = true
      verifyAgain ||= verify
      return verify ? busy : undefined
    }
    busy = (async () => {
      do {
        requested = verifyAgain = false
        await serializedSync()
      } while (requested && !retry && !offline && (verifyAgain || player?.dirty))
    })().finally(() => { busy = null })
    return busy
  }
  function flush() {
    persist()
    clearTimeout(checkpoint)
    checkpoint = null
    if (!player) {
      requested = true
      return
    }
    if (!player.owner) return report(localStatus())
    if (retry || offline) return report(retry ? message : localStatus())
    if (!player.dirty) return report('云端已同步')
    report('正在同步')
    return run(false)
  }
  function refresh() {
    offline = false
    stopRetry()
    persist()
    return run(true)
  }
  function disconnect() {
    offline = true
    stopRetry()
    resumeLocal()
    report(player.owner && !player.dirty && player.localOK ? '离线 · 本机存档' : localStatus())
  }
  report(message)
  const initialized = globalThis.navigator?.onLine === false ? Promise.resolve(disconnect()) : run(true)
  return {
    initialized, flush, refresh, disconnect, selectPlayer, record: tally.record, counts,
    pagehide() {
      if (!player && (tally.dirty || reached)) resumeLocal()
      return flush()
    },
    restart() { quietThrough = reached },
    advance(kmh) {
      const before = reached
      while (reached < awards.length && kmh >= awards[reached].kmh) reached++
      if (!player || before === reached || reached <= player.medals) return
      const previous = player.medals
      persist()
      if (player.owner && (previous >> 2) !== (player.medals >> 2)) flush()
      else report(localStatus())
    },
  }
}
