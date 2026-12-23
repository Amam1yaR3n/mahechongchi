export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a, b, t) => a + (b - a) * t
export const MACH_KMH = 1235, LIGHT_KMH = 1079252849
export const SIZE = 96,
  LIGHT = 720,
  SPACE = 1440,
  MAX_SPEED = 396
export const tileAt = (v) => Math.floor(v / SIZE + 0.5)
export const key = (i, j) => i + ',' + j
export function hash(x, z, s = 0) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function random(i, j) {
  let a = (hash(i, j) * 4294967296) | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
// The display speed is fictional. Bounded scene displacement keeps streaming and steering tractable.
const curve = [
  [0, 5, 1.8],
  [5, 22, 6.2],
  [12, 43, 11],
  [26, 100, 20],
  [45, 215, 30],
  [75, 480, 41],
  [120, MACH_KMH, 52],
  [240, 12350, 66],
  [360, 123500, 79],
  [510, 10792528, 101],
  [630, 330000000, 134],
  [LIGHT, LIGHT_KMH, 174],
  [SPACE, 100 * LIGHT_KMH, MAX_SPEED],
]
export function pace(t, age) {
  const k = curve.findIndex((p) => p[0] >= t)
  if (k === 0) return { kmh: 5, v: 1.8 }
  if (k < 0) {
    // Past the final terrestrial peak, keep gaining speed indefinitely.
    // Compress interstellar distances so nearby planets remain readable.
    const elapsed = t - SPACE
    return { kmh: 100 * LIGHT_KMH * (1 + elapsed / 20) ** 2,
      v: MAX_SPEED * (1 + 1.2 * Math.log1p(elapsed / 14)) }
  }
  const [x, y, z] = curve[k - 1],
    [X, Y, Z] = curve[k],
    a = (t - x) / (X - x)
  // Every era reaches the same scene speed, with its own speedometer
  // ceiling so the higher light-speed medals still unlock in order.
  const ratio = X === SPACE && epochs[age]?.limit ? epochs[age].limit : Y / y
  return { kmh: y * ratio ** a, v: mix(z, Z, a) }
}
// Journey units are running seconds at 1x, except for the fixed three-second hold.
const STARTUP = 72, REWIND = 54, HOLD_RATE = 24, HOLD = 3 * HOLD_RATE
const MODERN = 360, RECHARGE = 288
const SONIC = 120, HYPER = 360

// Invert the quadratic between Mach 1 and light speed for precisely timed cues.
export function journeyAtSpeed(e, game) {
  const delta = game - SONIC
  return e.sonic + 2 * delta / (e.slope + Math.sqrt(e.slope ** 2 + 4 * e.bend * delta))
}

export const epochs = [
  ['现代', 2026, 2],
  ['工业时代', 1900, 4],
  ['古代', 1200, 8],
  ['冰河时代', -18000, 16],
  ['恐龙时代', -66000000, 32],
  ['远古地球', -252000000, 64],
  ['原始地球', -3900000000, 100],
  ['宇宙', -4600000000],
].map(([name, year, limit], i) => {
  const start = i ? MODERN + REWIND + HOLD + (i - 1) * (RECHARGE + REWIND + HOLD) : 0
  if (!limit) return { name, year, start }
  const sonic = start + (i ? 96 : 120)
  const light = start + (i ? RECHARGE : MODERN)
  const hold = light + REWIND
  // Continue the opening slope through Mach 1, then accelerate to LIGHT.
  const slope = (SONIC - STARTUP) / (sonic - start - STARTUP)
  const duration = light - sonic
  const bend = (LIGHT - SONIC - slope * duration) / duration ** 2
  const epoch = { name, year, start, sonic, light, hold, end: hold + HOLD, limit, slope, bend }
  return { ...epoch, hyper: journeyAtSpeed(epoch, HYPER) }
})
export const JOURNEY = epochs.at(-1).start
export const era = journey => epochs.findLastIndex(e => journey >= e.start)

export function journeySeconds(rate) {
  const holds = (epochs.length - 1) * HOLD
  return (JOURNEY - holds) / rate + holds / HOLD_RATE
}

// A frame can straddle either edge of the hold. Spend only the part
// inside it at the fixed rate, then carry the rest into the next acceleration.
export function advanceJourney(journey, dt, rate) {
  const e = epochs[era(journey)]
  if (!e.limit || journey + dt * rate <= e.hold) return journey + dt * rate
  if (journey < e.hold) {
    dt -= (e.hold - journey) / rate
    journey = e.hold
  }
  const remaining = (e.end - journey) / HOLD_RATE
  if (dt <= remaining) return journey + dt * HOLD_RATE
  return e.end + (dt - remaining) * rate
}

export function progressAt(journey) {
  const age = era(journey)
  const e = epochs[age]
  if (!e.limit) return { age, game: SPACE + (journey - JOURNEY), multiplier: 1, untilSwap: 0 }
  if (journey >= e.hold) return { age, game: SPACE, multiplier: 0, untilSwap: (e.end - journey) / HOLD_RATE }
  if (journey >= e.light) {
    const multiplier = (SPACE - LIGHT) / REWIND
    return { age, game: LIGHT + (journey - e.light) * multiplier, multiplier, untilSwap: Infinity }
  }
  // Ease into the first strides through the arrival fade. Use the
  // remaining average slope so the sonic cue still lands on the crossing.
  if (journey < e.sonic) {
    const t = journey - e.start
    const game = t < STARTUP ? t * t / STARTUP
      : STARTUP + e.slope * (t - STARTUP)
    const multiplier = (SONIC - game) / (e.sonic - journey)
    return { age, game, multiplier, untilSwap: Infinity }
  }
  const t = journey - e.sonic
  const game = journey === e.hyper ? HYPER : SONIC + t * (e.slope + e.bend * t)
  // Mean slope to the next breakthrough, so the countdown stays exact
  // even while the instantaneous rate changes from frame to frame.
  const target = journey < e.hyper ? e.hyper : e.light
  const multiplier = e.slope + e.bend * (t + (target - e.sonic))
  return { age, game, multiplier, untilSwap: Infinity }
}

export const rank = (t) =>
  t >= SPACE
    ? '星际奔跑'
    : t >= LIGHT
      ? '时间逆转'
      : t >= 630
        ? '逼近光速'
        : t >= 360
          ? '超高速'
          : t >= 120
            ? '超音速'
            : t >= 45
              ? '踏浪者'
              : t >= 26
                ? '疾行者'
                : t >= 8
                  ? '运动健将'
                  : '普通人'
// Only running slows or reverses the world. A stop preserves journey progress.
export const timeRate = (t, running) => !running ? 1 : t >= LIGHT ? -1 : clamp((LIGHT - t) / 130)
export const isWater = kind => kind === 'sea' || kind === 'river' || kind === 'lake'

// Keep a wooded catchment and a one-tile rim around each inland basin.
// The rim separates the freshwater shore field from ocean and city tiles.
export function basinAt(i, j) {
  const a = Math.round(i / 22), b = Math.round(j / 22)
  const u = i - a * 22, v = j - b * 22
  if ((!a && !b) || Math.abs(u) > 3 || v < -3 || v > 5) return null
  const seed = hash(a, b, 873)
  if (seed > .78) return null
  return { u, v, phase: (seed - .42) * 7 }
}

export const INTRO_RADIUS = 17 // tiles
export function biome(i, j) {
  const d = Math.hypot(i, j)
  if (d < 3.6) return 'city'
  if (d < 5.7) return 'forest'
  if (d < 7.5) return 'ridge'
  // Coastal cities break up the introductory sea and dune rings, so
  // following the coast also leads back into streets.
  if (d < INTRO_RADIUS && Math.abs(Math.abs(i) - Math.abs(j)) <= 2) return 'city'
  if (d < 9) return 'beach'
  if (d < 13) return 'sea'
  if (d < INTRO_RADIUS) {
    const axis = Math.min(Math.abs(i), Math.abs(j))
    return axis >= 2 && axis <= 4 ? 'city' : 'desert'
  }
  const basin = basinAt(i, j)
  if (basin) {
    const { u, v } = basin
    if (Math.abs(u) === 3 || v === -3 || (Math.abs(u) >= 1 && v >= 2 && v <= 4)) return 'ridge'
    return 'forest'
  }
  // A settlement belt separates neighbouring regions. Offset each row so
  // straight runs also reach the interior, without prescribing a route.
  const row = Math.floor(j / 8)
  const x = i + Math.floor(hash(0, row, 97) * 8)
  const col = Math.floor(x / 8)
  const u = x - col * 8 - 3 - Math.floor(hash(col, row, 98) * 2)
  const v = j - row * 8 - 3 - Math.floor(hash(col, row, 99) * 2)
  const radius = Math.hypot(u, v)
  const zone = hash(col, row, 100)
  // Widen existing bays and add new ones without moving the inland basins.
  // Choose the reach once per region so the coast stays contiguous.
  const coastal = zone < .28 || hash(col, row, 11461) < .14
  if (coastal && radius <= 2 + 1.3 * hash(col, row, 11462)) return 'sea'
  if (radius > 2 + hash(i, j, 101) * .6) return 'city'
  if (coastal) return 'beach'
  if (zone < .5) return radius <= 2 ? 'desert' : 'plain'
  if (zone < .78 && radius <= 1.5) return 'ridge'
  return 'forest'
}
// First intersection on a horizontal segment, with an expanded box for the runner.
export function sweep(x, z, dx, dz, o, pad = 0.3) {
  const w = o.w * 0.5 + pad,
    h = o.d * 0.5 + pad,
    rx = o.x - x,
    rz = o.z - z
  if (Math.abs(rx) > w + Math.abs(dx) || Math.abs(rz) > h + Math.abs(dz)) return null
  const X = dx ? rx / dx : 0,
    Z = dz ? rz / dz : 0,
    a = dx ? Math.abs(w / dx) : Infinity,
    b = dz ? Math.abs(h / dz) : Infinity
  const t = Math.max(X - a, Z - b)
  if (t > 1 || Math.min(X + a, Z + b) < Math.max(0, t)) return null
  if (t < 0 && rx * dx + rz * dz <= 0) return null
  return { t: Math.max(0, t), axis: X - a > Z - b ? 'x' : 'z' }
}

// Dates stand still during acceleration. Only the light-speed burst
// rewinds history, so losing speed never sends the date forward.
export function dateLabel(journey) {
  const age = era(journey)
  if (age === 7 || journey < epochs[0].light) return ''
  const { year: from, light, end } = epochs[age]
  const to = epochs[age + 1].year
  const a = clamp((journey - light) / (end - light))
  const y = Math.round(from < 0 ? -Math.exp(mix(Math.log(-from), Math.log(-to), a)) : mix(from, to, a))
  if (y > 0) return y + ' 年'
  if (y <= -1e8) return '距今 ' + (-y / 1e8).toFixed(2) + ' 亿年'
  if (y <= -1e4) return '距今 ' + (-y / 1e4).toFixed(1) + ' 万年'
  return '公元前 ' + Math.max(1, -y) + ' 年'
}
