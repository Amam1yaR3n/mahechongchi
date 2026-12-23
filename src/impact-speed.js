import { clamp, pace } from './rules.js'

// All direct-contact cutoffs use the speedometer, independent of scene
// compression, era, and the rate at which the speedometer advances.
export const skidDuration = .56
export const carSpeed = { nudge: 70, slide: 135, tip: 200, launch: 330, throw: 660 }
export const motorSpeed = { nudge: 55, slide: 110, tip: 165, launch: 275, throw: 550 }
export const directSpeed = {
  coalWagon: 660, coalLoad: 220,
  oxCart: 330, oxLoad: 165, coach: 275, person: 35, personLaunch: 80, pole: 110, antenna: 110, car: carSpeed.slide, motorcar: motorSpeed.slide, cactus: 105,
  cycad: 100, bennettite: 180, fern: 180, araucaria: 420, raft: 35, pterosaur: 420,
  horse: 420, mammoth: 1100, saberCat: 330, woollyRhino: 990, giantDeer: 550, caveBear: 660, sauropod: 1540, beast: 1350,
  boat: 360, sailboat: 680, steamer: 1100, turbine: 990,
  eave: 165, pagoda: 880, stack: 550, basalt: 880, iceberg: 1100, mesa: 1200, vent: 1350, lavaBomb: 360, sulfur: 275, sulfurSide: 135,
  smoker: 660, smokerLip: 330,
  icicle: 110, iceLedge: 440, floe: 440, floePiece: 165,
  granary: 550, grainGate: 135, strawRoof: 220,
  stoneLantern: 360, lanternLid: 135, lanternChamber: 220,
  paifang: 660, gateWing: 360, gatePlaque: 135,
  stall: 180, stallCloth: 85, stallTray: 55,
  coalPile: 220, coalEdge: 55, coalCrown: 110,
  barrel: 165, barrelTip: 70,
  boiler: 770, boilerValve: 135,
  waterTower: 880, tankLeg: 440, tankPipe: 110,
  iceCamp: 275, campHide: 85,
  lavaArch: 990, archCrown: 550,
  lavaDome: 1100, domeShell: 550,
  rimBlock: 660, craterRim: 1200,
  crystalBlade: 220, crystalFan: 440, crystalCluster: 770,
  magmaBubble: 80,
  lavaPlate: 660, platePiece: 275,
  fountain: 990, fountainRim: 440,
  iron: 1540, ironScale: 880,
  pumice: 220, pumiceSmall: 110,
}

// Near-field wake thresholds in displayed Mach, before distance and height checks.
// Entries are successive reactions, from the first loose part to the whole object.
// Old scenery still uses mach / waveFactor. Never apply that factor to this table.
export const wakeMach = {
  lavaBomb: [1.65], // split
  sulfur: [1.1, 1.65], // side, core
  smoker: [1.65, 3.3], // lip, pipe
  lavaArch: [3.3, 6.6], // crown, legs
  lavaDome: [2.2, 7.7], // shell, core
  pumice: [1.1, 1.32], // small, raft

  iron: [3.3, 11], // scale, core
  fountain: [1.1, 2.2, 5.5], // bend, lip, vent
  lavaPlate: [1.65, 3.3], // edge, slab
  magmaBubble: [1.1], // pop
  crystalCluster: [1.65, 3.85], // fan, cluster
  craterRim: [3.3, 8.8], // bank, ring

  saberCat: [1.1, 1.32], // startle, lift
  woollyRhino: [1.1, 2.09],
  giantDeer: [1.1, 1.65],
  caveBear: [1.1, 1.76],
  iceCamp: [1.1, 1.32, 1.98], // fire, hide, frame
  icicle: [1.1, 1.65], // long spikes, row
  floe: [1.1, 1.98], // piece, floe

  coach: [1.32], // detach
  motorcar: [0.33, 1.1], // sway, launch
  coalWagon: [1.65, 3.3], // load, derail
  waterTower: [1.1, 2.75, 5.5], // pipe, leg, tank
  boiler: [1.65, 4.4], // vent, eject
  barrel: [1.1, 1.32], // roll, split
  coalPile: [1.1, 1.32, 1.76], // edge, crown, bank

  oxCart: [1.1, 1.65], // load, wheels
  horse: [1.1, 1.54], // startle, leap
  stall: [1.1, 1.32, 1.65], // tray, canvas, frame
  paifang: [1.1, 2.2, 3.74], // plaque, wing, hall
  stoneLantern: [1.1, 1.65, 2.75], // flame, lid, base
  granary: [1.1, 1.65, 3.3], // door, roof, frame
}

// Logarithmic speed interpolation may land a few ulps below an exact cutoff.
export function wakeStage(limits, actualMach) {
  const m = actualMach * (1 + 8 * Number.EPSILON)
  let stage = 0
  while (stage < limits.length && m >= limits[stage]) stage++
  return stage
}

export const sizeFactor = o => clamp(Math.sqrt(o.size ?? 1), .9, 1.5)
const landAnimals = new Set(['horse','saberCat','woollyRhino','giantDeer','caveBear'])
export const landLiftMach = o => (landAnimals.has(o.type) ? wakeMach[o.type][1] :
  o.tile.age===3 ? 2.2 : 2.75) * sizeFactor(o)

export function directKmh(o) {
  if (o.motor && o.type === 'car') return motorSpeed.slide
  if (o.type === 'tower') {
    if (o.tile.age === 2 && o.landmark) return directSpeed.pagoda
    return [1350, 1100, 550][o.tile.age]
  }
  if (o.type === 'rock') return o.h < .8 ? 220 : o.h < 1.5 ? 360 : 550
  if (o.type === 'tree') return directSpeed[o.variety] ?? directSpeed[o.species] ?? (o.h < 6 ? 150 : 200)
  if (o.type === 'animal' || o.type === 'beast' || o.type==='pterosaur' || landAnimals.has(o.type)) {
    const kind=o.type==='animal' ? (o.tile.age===3?'mammoth':'sauropod') : o.type
    return Math.round(directSpeed[kind] * sizeFactor(o))
  }
  return directSpeed[o.type] ?? Infinity
}

// Speedometer Mach. Contact, first response, displacement and full rotation
// are independent. A stationary landmark can have no preliminary movement.
export const giantStages = {
  elephant:    {hit:1.32, react:1.1, lift:2.75, spin:5.5},
  ankylosaur:  {hit:2.2,  react:1.1, lift:4.4,  spin:7.7},
  rex:         {hit:2.42, react:1.1, lift:4.95, spin:8.8},
  triceratops: {hit:2.64, react:1.1, lift:5.5,  spin:9.9},
  octopus:     {hit:1.8,  react:1.1, lift:3.3,  spin:5.5},
  mosasaur:    {hit:3.3,  react:1.1, lift:6.6,  spin:11},
  whale:       {hit:3.3,  react:1.1, lift:8.8,  spin:13.2},
  airship:     {hit:1.98, react:1.1, lift:3.3,  spin:5.5},
  airliner:    {hit:2.75, react:1.65, lift:5.5,  spin:8.8},
  bell:        {hit:2.2,  react:1.65, lift:4.4,  spin:6.6},
  meteor:      {hit:4.4,  lift:8.8, spin:11},
  banyan:      {hit:1.5,  react:1.65,lift:6.6},
  statue:      {hit:2.75, lift:6.6},
  dragonboat:  {hit:1.8,  react:1.98,lift:5.5,  spin:6.6},
  wheel:       {hit:2.2,  react:2.42,lift:8.8,  spin:8.8},
  train:       {hit:3.3,  lift:6.6, spin:8.8},
  freighter:   {hit:3.3,  react:3.63,lift:13.2, spin:13.2},
}
export const giantMach = Object.fromEntries(Object.entries(giantStages).map(([k,v])=>[k,v.hit]))
export function giantLimits(o) {
  const base=giantStages[o.type]
  if (o.type!=='elephant') return base
  const factor=sizeFactor(o)
  return { ...base, hit:base.hit*factor, lift:base.lift*factor, spin:base.spin*factor }
}

export const waveFactor = 1.1
export const speedKmh = p => pace(p.game ?? 0, p.age).kmh
