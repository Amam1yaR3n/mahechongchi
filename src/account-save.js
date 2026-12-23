import { readCounts, sumCounts } from './destruction.js'

// A private, random identifier in each Toy account. No nickname, avatar,
// shared browser identifier or platform profile permission is needed.
const ownerPrefix = 'mahechongchi_owner_v2_'
export const ownerKey = id => ownerPrefix + id
const localKey = id => 'mahechongchi.account.v2.' + id
export const sessionKey = 'mahechongchi.session.v2'
const legacyKey = 'mahechongchi_destruction_v1'
const prefix = 'mahechongchi_save_v2_'
export const validId = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id)
export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  n => n.toString(16).padStart(2, '0')).join('')

// Two devices can both see an empty account on their first launch. Store
// markers under distinct keys so neither can invalidate the other's saves.
export function accountIds(data) {
  return Object.keys(data).filter(k => k.startsWith(ownerPrefix) && data[k] === '1')
    .map(k => k.slice(ownerPrefix.length)).filter(validId).sort()
}
export function chooseAccount(ids, storage, current) {
  if (ids.includes(current)) return current
  try {
    const cached = ids.find(id => storage?.getItem(localKey(id)))
    if (cached) return cached
  } catch {}
  return ids[0]
}

export function parse(raw) {
  try { return JSON.parse(raw) ?? {} } catch { return {} }
}

// Storage values have a 1 KiB budget. The IDs in this list are append-only,
// independent of display order. Shorter records predate the newer kinds.
const fields = [
  'tower','factory','timber','pagoda','lamp','signal','turbine','wheel','bell','statue',
  'car','train','airliner','airship','boat','steamer','sailboat','dragonboat','freighter',
  'person','elephant','mammoth','whale','octopus','sauropod','rex','triceratops','ankylosaur',
  'pterosaur','beast','mosasaur','tree','banyan','cactus','araucaria','fern','cycad','raft',
  'rock','mesa','iceberg','vent','basalt','meteor',
  'maple','fir','fiddlehead','sedan','taxi','motorboat','skiff','granite','sandstone','iceRock','lavaRock','bennettite',
  'lavaBomb','sulfur','smoker','lavaArch','lavaDome','pumice','iron','fountain','lavaPlate','magmaBubble','crystalCluster','craterRim','saberCat','woollyRhino','giantDeer','caveBear','iceCamp','icicle','floe','coach','motorcar','coalWagon','waterTower','boiler','barrel',
  'rockPlanet','coalPile','oxCart','horse','stall','paifang','stoneLantern','granary','magmaPlanet','icePlanet','eclipsePlanet','ringPlanet','binaryStars','pulsar','blackHole',
]
// Nine base-64 digits fit all 53 safe integer bits without bitwise truncation.
const digits='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_'
function wideWord(n) {
  let word=''
  for (let i=0;i<9;i++,n=Math.floor(n/64)) word=digits[n%64]+word
  return word
}
function encode(counts, medals) {
  const values = [medals, ...fields.map(k => counts[k] || 0)]
  while (values.length > 1 && !values.at(-1)) values.pop()
  const raw = JSON.stringify(values)
  // Preserve the original numeric array for ordinary saves. In the worst
  // case a safe integer takes 11 base-32 digits instead of 16 decimal ones.
  if (raw.length <= 1024) return raw
  const words = values.map(n => n.toString(32))
  const dotted = 'b32:' + words.join('.')
  if (dotted.length <= 1024) return dotted
  if (8 + words[0].length + 11 * (words.length-1) > 1024)
    return 'b64:' + words.length.toString(32).padStart(2,'0') + values.map(wideWord).join('')
  // 85 maxed counters plus medals exceed the dotted format by one
  // byte. Keep the word count to detect truncation, even at a boundary.
  // At 92 counters the padded medal field would put a worst-case
  // record over 1 KiB. Store its length and keep each counter intact.
  if (7 + 11 * words.length > 1024) {
    const medal=words.shift()
    return 'b32:!' + words.length.toString(32).padStart(2,'0') + medal.length.toString(32) +
      medal + words.map(n=>n.padStart(11,'0')).join('')
  }
  return 'b32:~' + words.length.toString(32).padStart(2, '0') +
    words.map(n => n.padStart(11, '0')).join('')
}
function decode(raw) {
  let values
  if (raw.startsWith('b64:')) {
    const count=parseInt(raw.slice(4,6),32)
    if (!/^b64:[0-9a-v]{2}[0-9a-zA-Z_-]+$/.test(raw) || raw.length!==6+9*count)
      throw Error('Invalid cloud record')
    values=Array.from({length:count},(_,i)=>{
      let n=0
      for (const c of raw.slice(6+9*i,15+9*i)) n=n*64+digits.indexOf(c)
      return n
    })
  } else if (raw.startsWith('b32:!')) {
    const count=parseInt(raw.slice(5,7),32), size=parseInt(raw[7],32)
    if (!/^[0-9a-v]+$/.test(raw.slice(5)) || !size || size>11 || raw.length!==8+size+11*count)
      throw Error('Invalid cloud record')
    const start=8+size
    values=[parseInt(raw.slice(8,start),32), ...Array.from({length:count},(_,i)=>
      parseInt(raw.slice(start+11*i,start+11*(i+1)),32))]
  } else if (raw.startsWith('b32:~')) {
    const count = parseInt(raw.slice(5, 7), 32)
    if (!/^[0-9a-v]+$/.test(raw.slice(5)) || raw.length !== 7 + 11 * count)
      throw Error('Invalid cloud record')
    values = Array.from({length:count}, (_, i) => parseInt(raw.slice(7+11*i, 18+11*i), 32))
  } else if (raw.startsWith('b32:')) {
    values = raw.slice(4).split('.').map(n => /^[0-9a-v]{1,11}$/.test(n) ? parseInt(n, 32) : NaN)
  } else values = JSON.parse(raw)
  if (!Array.isArray(values) || !values.length || values.length > fields.length + 1 ||
      !values.every(n => Number.isSafeInteger(n) && n >= 0)) throw Error('Invalid cloud record')
  return { medals: values[0], counts: readCounts(Object.fromEntries(fields.map((key, i) => [key, values[i+1]]))) }
}

function maximum(a, b) {
  const next = { ...a }
  for (const [key, n] of Object.entries(b)) next[key] = Math.max(next[key] || 0, n)
  return next
}

// Every browser contributes a monotonically increasing counter per kind.
// Retrying a write replaces only this device's contribution. No receipt
// expiry, read/modify/write of a shared total, or global dirty flag.
export function accountSave(owner, storage, awards) {
  const key = localKey(owner)
  let cached = {}
  try { cached = parse(storage?.getItem(key)) } catch {}
  const device = validId(cached.device) ? cached.device : randomId()
  const cloudKey = prefix + owner + '_' + device
  let mine = readCounts(cached.mine), rest = readCounts(cached.rest)
  const validMedals = n => Number.isInteger(n) && n >= 0 && n <= awards.length ? n : 0
  let medals = validMedals(cached.medals), confirmed, localOK = false

  function save(delta = {}, earned = 0) {
    // Include increments already persisted by another tab on this device.
    let latest
    try { latest = parse(storage?.getItem(key)) } catch {}
    if (latest?.device === device) {
      mine = maximum(mine, readCounts(latest.mine))
      medals = Math.max(medals, validMedals(latest.medals))
    }
    mine = sumCounts(mine, delta)
    medals = Math.max(medals, earned)
    localOK = false
    try {
      if (!storage) return
      storage.setItem(key, JSON.stringify({ device, mine, rest, medals }))
      localOK = true
    } catch {} // Keep in memory and continue trying cloud storage.
  }

  function merge(data) {
    const ids = accountIds(data)
    if (!ids.includes(owner)) throw Error('Account changed')
    // Old totals are a read-only baseline. Never import the guest's local data.
    let others = readCounts(parse(data[legacyKey]).counts)
    let earned = awards.findLastIndex((a, i) => data[a.key] === '1' ||
      data['zhuguang_speed_v1_' + (i+1)] === '1') + 1
    let remote = {}
    for (const [name, raw] of Object.entries(data)) {
      if (!name.startsWith(prefix)) continue
      const parts = name.slice(prefix.length).split('_')
      if (parts.length !== 2 || !ids.includes(parts[0]) || !validId(parts[1])) continue
      const value = decode(raw)
      earned = Math.max(earned, validMedals(value.medals))
      if (name === cloudKey) remote = value.counts
      else others = sumCounts(others, value.counts)
    }
    rest = others
    mine = maximum(mine, remote)
    confirmed = encode(remote, earned)
    save({}, earned)
  }

  return {
    owner, key, save, merge,
    get medals() { return medals },
    get localOK() { return localOK },
    get dirty() { return confirmed !== encode(mine, medals) },
    counts: () => sumCounts(rest, mine),
    async upload(write) {
      const snapshot = encode(mine, medals)
      if (snapshot === confirmed) return
      await write({ [cloudKey]: snapshot })
      confirmed = snapshot
    },
  }
}
