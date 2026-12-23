import { sailboatModel } from './red-sails.js'
import { steamerModel } from './steamer.js'
import { hash, random, INTRO_RADIUS } from './rules.js'
import { elevation, shoreDistance, currentAt } from './terrain.js'

// Buildings keep these parts with their destructible shell. Outside towns
// the same silhouettes stand on their own foundations.
export function chimney(add, x, y, z, h) {
  add('stack', x, y + h / 2, z, 3.1, h, 3.1, 0xad4f33)
  add('rock', x, y + h, z, 3.2, 1.1, 3.2, 0x43333a)
  for (let k = 0; k < 5; k++) {
    const w = 3.6 + 1.55 * k
    add('smoke', x + .63 * k * k, y + h + 2 + k * 2.8, z, w, w, w, 0x72646a, k)
  }
}

export function pagoda(add, x, y, z, w, levels) {
  const roof = levels > 1 ? 0x215064 : 0x493b48
  for (let k = 0; k < levels; k++) {
    if (k) {
      add('box', x, y + 1.65, z, w * .66, 3.6, w * .66, 0xad331d)
      add('box', x, y + 2.05, z, w * .68, 1, w * .68, 0xffc265)
      y += 3.3
    }
    add('eave', x, y + 1.12, z, w, 2.3, w, roof)
    add('box', x, y - .12, z, w * .96, .31, w * .96, 0xe79b43)
    w *= .865
  }
  if (levels > 1) {
    add('peak', x, y + 3.7, z, 1.4, 4.6, 1.4, 0xe2a642)
    add('stone', x, y + 5.1, z, 1, 1, 1, 0xffce58)
  }
}

function turbine(add, x, y, z, r) {
  const h = 24 + r() * 17, yaw = r() * 1.5 - .75
  add('rock', x, y - 1, z, 4, 6, 4, 0x52536a)
  add('rock', x, y + h / 2, z, 1.68, h, 1.68, 0xe6eef6)
  add('box', x, y + h, z, 1.9, 2, 4, 0xe6eef6, yaw)
  const dx = Math.sin(yaw) * 2.2, dz = Math.cos(yaw) * 2.2
  add('stone', x + dx, y + h, z + dz, 2.2, 2.2, 2.2, 0xff572f)
  const span = h * .46
  for (let k = 0; k < 3; k++)
    add('blade', x + dx, y + h, z + dz, span, span, span, 0xf3fbff, yaw, 0, h + k * Math.PI * 2 / 3)
}

function mill(add, x, y, z, r) {
  const h = 6 + r() * 6
  add('rock', x, y - 1, z, 16, 7, 13, 0x58505a)
  add('tower', x, y + h / 2 + 2, z, 14, h, 10, 0xb45a3c)
  add('box', x, y + h + 2, z, 14.6, .8, 10.6, 0x413b45)
  chimney(add, x + 3, y + h + 2, z, 14 + r() * 15)
}

function temple(add, x, y, z, r) {
  add('rock', x, y - 1, z, 17, 7, 17, 0x82746a)
  add('box', x, y + 5, z, 9, 6, 9, 0xc84122)
  add('box', x, y + 6, z, 9.2, 1.7, 9.2, 0xf5c37b)
  pagoda(add, x, y + 8, z, 15, 4 + Math.floor(r() * 4))
}

function glacier(add, x, y, z, r, land) {
  // A broad front with a tapered flank at each end. Keep the original
  // random draw count and central anchor so neighbouring sites don't move.
  const h = 9 + r() * 8
  const heading = (hash(x,z,933) - .5) * 1.25
  const c = Math.cos(heading), s = Math.sin(heading)
  for (let k = -2; k <= 2; k++) {
    const size = r(), turn = r(), reach = r()
    const side = k * 8.1
    const offset = k ? (reach - .5) * 9 - Math.abs(k) * 1.6 : 0
    const X = x + side*c + offset*s, Z = z - side*s + offset*c
    const height = h * (k ? (1 - .14 * Math.abs(k)) * (.89 + .28*size) : 1)
    const w = 11.25 + size*3.55, d = 19 + reach*8 - Math.abs(k)*1.1
    const reverse = k === (heading < 0 ? 1 : -1) || (Math.abs(k)===2 && k*heading>0 && turn<.45)
    const yaw = heading + (turn-.5)*1.32 + (reverse ? Math.PI : 0)
    const roll = k ? (reach-.5)*.47 - k*.055 : -.055
    const pitch = k ? (size-.5)*.32 : .025
    add('iceberg', X, k ? elevation(land,X,Z) : y, Z, w, height, d,
      size < .5 ? 0x308ec6 : 0x58bbdf, yaw, pitch, roll)
  }
}

function flock(add, x, y, z, r) {
  const h = y + 13 + r() * 16
  const yaw = (r() > .5 ? Math.PI : 0) + r() - .5
  const count = 1 + Math.floor(r() * 3)
  for (let k = 0; k < count; k++) {
    const s = 1.28 - k * .21
    add('pterosaur', x + k * 7, h + 3 * k, z - k * 8, s, s, s, k ? 0x885045 : 0xb35432, yaw, .15, -.08)
  }
}

function volcano(add, x, y, z, r) {
  const h = 9 + r() * 32, w = 22 + r() * 13
  add('volcano', x, y + h * .5 - 3, z, w, h + 6, w, 0x544049, r() * 6)
  if (h < 19) return
  for (let k = 0; k < 5; k++) {
    const d = 6 + k * 3
    add('smoke', x + k * k, y + h + 3 + 5 * k, z, d, d, d, k ? 0x695565 : 0xff692b, k)
  }
}

function basalt(add, x, y, z, r) {
  const h = 12 + r() * 26
  for (let k = -2; k <= 2; k++) {
    const height = h * (1 - .31 * Math.abs(k)) * (.75 + r() * .45)
    const X = x + 4 * k, Z = z - k * 2
    add('rock', X, y + height / 2 - 3, Z, 6, height + 6, 6, 0x3b2639)
    add('ember', X, y + height, Z, 4, .54, 4, 0xff6c16)
    add('rock', X, y + height + 1.1, Z, 4.5, 1.8, 4.5, 0x483041)
  }
}

// Probability of keeping each whole group, including ships in place of buildings.
const styles = [
  [turbine, .52],
  [mill, .55],
  [temple, .49],
  [glacier, .64],
  [flock, .58],
  [volcano, .49],
  [basalt, .61],
]
const discard = () => {}

function landmarkDensity({ age, kind, land, i, j }, base) {
  if (age === 3) return kind === 'desert' ? .16 :
    kind === 'plain' ? .34 : kind === 'forest' && !land?.ridge ? .42 : base
  // Keep the introductory rings and the river/lake settlements intact.
  if (Math.hypot(i, j) < INTRO_RADIUS || land?.inland) return base
  if (age >= 5) {
    // Keep whole volcanic chains and column fans. Between them, leave
    // lower ground available for arches, domes and impact basins.
    if (kind !== 'plain' && kind !== 'beach' && kind !== 'sea') return base
    const field = hash(Math.floor(i / 3), Math.floor(j / 3), 740 + age) < .28
    return field ? base : age === 5 ? .22 : .29
  }
  if (age <= 2) {
    if (kind === 'desert') return .12
    if (kind === 'plain' || kind === 'beach') return .24
    if (kind === 'ridge' && age > 0) return .33
  }
  if (kind === 'forest' && !land?.ridge) return age === 4 ? .27 : .18
  if (kind === 'sea') {
    // Neighbouring tiles share a wind farm, leaving longer open sea lanes.
    if (age === 0) return hash(Math.floor(i / 3), Math.floor(j / 3), 734) < .24 ? .60 : .09
    if (age === 4) return .43
  }
  return base
}

export function landmarks(tile, registerBuilding, registerTurbine, registerShip) {
  const { age, i, j, grid, land } = tile
  const parts = []
  if (tile.kind === 'city') return parts
  const [style, base] = styles[age]
  const density = landmarkDensity(tile, base)
  const seed = 170 + 2 * age
  const left = hash(i, j, seed) < density
  const right = hash(i, j, seed + 1) < density
  if (!left && !right) return parts
  // Independent seed keeps the existing trees, rocks and hit history stable.
  const r = random(i + 137, j - 401)
  const add = (...a) => parts.push(a)
  const diagonal = r() < .5 ? -1 : 1
  for (const side of [-1, 1]) {
    const keep = side === -1 ? left : right
    if (!keep && side === 1) break
    // Still consume the left group's random draws when only the right
    // survives, so its location and shape stay exactly where they were.
    let x = tile.x + side * (18 + 15 * r())
    let z = tile.z + side * diagonal * (15 + 19 * r())
    // Slide scenery to the bank of a river. A broad lake can host an
    // island, an offshore turbine or a ship without closing the channel.
    if (grid?.inland && age !== 4 && age < 6 && currentAt(grid, x, z) > .5) {
      if (shoreDistance(grid, x, z) > -10) {
        x = tile.x + side * 44
        for (const offset of [-33, 0, 33]) {
          if (shoreDistance(grid, x, z) <= -10) break
          z = tile.z + offset
        }
        if (shoreDistance(grid, x, z) > -10) continue
      }
    }
    const offshore = (age === 1 || age === 2) && shoreDistance(grid, x, z) > 12
    // Keep the existing ship lane and leave the opposite side open offshore.
    if (offshore && tile.kind === 'sea' && side > 0 && Math.hypot(i, j) >= INTRO_RADIUS) continue
    if (offshore && (grid.inland || side < 0)) {
      if (!keep) continue
      const model = age === 2 ? sailboatModel(x, z) : steamerModel(x, z)
      parts.push(...model.parts)
      registerShip?.(x, z, model)
    } else {
      const y = elevation(land, x, z), start = parts.length
      style(keep ? add : discard, x, y, z, r, land)
      if (keep && age === 0) registerTurbine?.(x,y,z,parts.slice(start))
      if (keep && (age === 1 || age === 2)) registerBuilding?.(x,y,z,parts.slice(start))
    }
  }
  return parts
}
