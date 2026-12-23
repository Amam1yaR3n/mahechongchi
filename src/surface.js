import { isWater, MACH_KMH, clamp, MAX_SPEED, LIGHT, pace } from './rules.js'
import { smooth } from './motion.js'
import { surfaceKind } from './terrain.js'

// Geography persists across eras, but the material beneath the runner can
// change. Share immutable profiles across the feet, pressure front and impacts.
function ground(id, dust, grit, accent, options) {
  return Object.freeze({
    id, dust, grit, accent, liquid: false, loose: false, liftKmh: MACH_KMH,
    lift: 1, opacity: 1, scale: 1, bounce: true, ...options,
  })
}
const streets = [
  ground('asphalt', 0xc3b8ac, 0x494044, 0xb08d6d, { steps: 'citySteps', paper: true }),
  ground('coal', 0x756965, 0x302b31, 0xa65840, { steps: 'citySteps', lift: 1.25, opacity: 1.22 }),
  ground('earth', 0xe7b279, 0xb38157, 0x994830, { steps: 'citySteps', scale: 1.14 }),
]
const grass = ground('grass', 0xd6a46a, 0x81604a, 0xb08d6d, { steps: 'grassSteps', leaves: [0x70973f, 0xd19b35] })
const jungle = ground('jungle', 0x9f8654, 0x5d5039, 0xb78b59, { steps: 'grassSteps', leaves: [0x31754b, 0x95ba42], scale: 1.5 })
const ridge = ground('rock', 0xbd9d80, 0x655255, 0xb08d6d, { steps: 'ridgeSteps' })
const beach = ground('wetSand', 0xffdc9b, 0xd7b079, 0xffe3b0, { steps: 'beachSteps', lift: .62, opacity: .72 })
const sand = ground('sand', 0xde8f4f, 0xffd889, 0xd47b39,
  { steps: 'desertSteps', loose: true, crest: 0xffcf8a, liftKmh: 100, bounce: false })
const snow = ground('snow', 0xb3e0fa, 0xf5fbff, 0x9ed7ff,
  { steps: 'snowSteps', loose: true, crest: 0xf5fcff, lift: 1.15, opacity: .71, bounce: false, ring: 0xa5e6ff })
const ice = ground('ice', 0xd5f5ff, 0x9adeff, 0xf1ffff,
  { steps: 'iceSteps', lift: .68, opacity: .65, scale: 1.32, shard: true, ring: 0x8eeaff })
const ash = ground('ash', 0x78676b, 0x50434b, 0xa77c67,
  { steps: 'ashSteps', loose: true, crest: 0xb09485, lift: 1.34, opacity: .69, bounce: false, ring: 0xffb294 })
// The old mountain footfalls remain audible under a layer of ash.
const ashRidge = Object.freeze({ ...ash, steps: 'ridgeSteps' })
const basalt = ground('basalt', 0x7b393b, 0x502735, 0xff912d,
  { steps: 'basaltSteps', lift: 1.55, opacity: 1.34, ember: true, ring: 0xff6018 })
const water = Object.freeze({ id: 'water', steps: 'seaSteps', liquid: true, grit: 0xb8faff, accent: 0xe8ffff, ring: 0x77e5ff })

// Sea, river and lake keep their shore coordinates even when frozen.
const waterByAge = [water, water, water, ice, water, water, basalt, null]
export const hasFrozenWater = age => waterByAge[age] === ice
export const hasLiquidWater = (age = 0) => waterByAge[age] === water

// The ocean shares the trailing wake until the era's light-speed milestone.
export const usesWaterWall = (game, inland) => !inland && game >= LIGHT

const lightSpeed = pace(LIGHT).v
// Start throwing spray around the sound barrier, well before the late
// rise in wake height. Keep a second stage for the approach to light.
export function wakeDrive(v) {
  return .55 * smooth(38, 86, v) + .45 * smooth(86, lightSpeed, v)
}

export function wakeBoost(v) {
  return smooth(82, lightSpeed, v) + .65 * smooth(lightSpeed, MAX_SPEED, v)
}

// The ordinary powder curve levels off at 100 scene units/s. Keep a
// second, gentler rise all the way through the last camera pullback.
export function sandSurge(v) {
  return .46 * clamp((v - 78) / 96) + .54 * clamp((v - 78) / (MAX_SPEED - 78))
}

export function canLiftParticles(surface, kmh) {
  return !!surface && !surface.liquid && kmh >= surface.liftKmh
}

export function surfaceFeedback(kind, age = 0) {
  if (!kind || age >= 7) return null
  if (isWater(kind)) return waterByAge[age]
  if (age === 6) return basalt
  if (hasFrozenWater(age)) return snow
  if (kind === 'beach') return beach
  if (kind === 'desert') return sand
  if (age === 5) return kind === 'ridge' ? ashRidge : ash
  if (kind === 'city' && streets[age]) return streets[age]
  if (kind === 'ridge') return ridge
  return age === 4 ? jungle : grass
}

export function feedbackAt(tile, x, z, age = tile?.age) {
  return surfaceFeedback(surfaceKind(tile, x, z), age)
}
