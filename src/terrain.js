import { SIZE, basinAt, biome, clamp, hash, mix } from './rules.js'

// Same world-space field as crust() in graphics.js. The bright part of
// a fault is a band around zero, not a property of the tile beneath it.
export function faultDistance(x,z) {
  const u = x*.24 + .26*Math.sin(z*.58) + .13*Math.sin(x*.97+z*.74)
  const v = z*.24 + .26*Math.sin(x*.58) + .13*Math.sin(z*.97+x*.74)
  return Math.abs(Math.sin(u+Math.sin(v)) + Math.sin(v*1.19) + .36*Math.sin(3*u+v))
}

// World units per second squared. Only the downward component is carried
// between steps, so leaving an uphill face starts a horizontal flight.
export const GRAVITY = 44
const MIN_DROP_SPEED = Math.sqrt(2 * GRAVITY * .035)
const HALF = SIZE / 2
export const TERRAIN_STEP = 6
const N = SIZE / TERRAIN_STEP
export const TILE_TRIANGLES = 2 * N * N
const STRIDE = N + 1
const fade = t => t * t * (3 - 2 * t)
const weights = Array.from({ length: STRIDE }, (_, i) => fade(Math.abs(i / N - .5)))
const flat = new Float32Array(STRIDE ** 2)

// Integrate the sea coverage of a square around each vertex. A straight
// coast gives distance in world units, corners round off into bays. Sample
// the same world coordinates on both sides of every streamed tile edge.
const REACH = 42
function shoreline(i, j) {
  const sea = [], city = []
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      const kind = biome(i + a, j + b)
      if (kind === 'sea' || kind === 'city')
        (kind === 'sea' ? sea : city).push([a * SIZE, b * SIZE])
    }
  if (!sea.length) return null
  const shore = new Float32Array(STRIDE ** 2)
  if (sea.length === 9) return shore.fill(REACH)
  const span = d => clamp(HALF + REACH - Math.abs(d), 0, 2 * REACH)
  for (let k = 0; k < shore.length; k++) {
    const u = (k % STRIDE) * TERRAIN_STEP - HALF, v = Math.floor(k / STRIDE) * TERRAIN_STEP - HALF
    let area = 0
    for (const [a, b] of sea) area += span(u - a) * span(v - b)
    if (!area) {
      shore[k] = -REACH
      continue
    }
    const x = i * SIZE + u, z = j * SIZE + v
    const bend = 8 * Math.sin(.048*x + .037*z) + 5 * Math.sin(.082*z - .069*x)
      + 2.1 * Math.sin(.178*x + .126*z) + 1.2 * Math.cos(.27*z - .18*x)
    const d = area / (2 * REACH) - REACH
    let edge = d + bend * (1 - fade(Math.abs(d) / REACH))
    // Leave room for a foreshore even where streets abut the ocean.
    for (const [a, b] of city)
      edge = Math.min(edge, Math.hypot(Math.max(0, Math.abs(u-a)-HALF), Math.max(0, Math.abs(v-b)-HALF)) - 12 + .35*bend)
    shore[k] = clamp(edge, -REACH, REACH)
  }
  return shore
}

// The surface can cross the tile boundary in either direction. Open water
// shares a flat support plane, independent of the animated wave crests.
export function makeSea(i, j) {
  return { heights: flat, x: i * SIZE - HALF, z: j * SIZE - HALF, shore: shoreline(i, j) }
}

// Positive distances are wet. The river widens into the lake, whose
// indented shore encloses a small island. All samples are basin-relative,
// so a channel and its flow coordinates continue across streamed edges.
function freshwater(basin) {
  const { u, v, phase } = basin
  const shore = new Float32Array(STRIDE ** 2)
  const current = new Float32Array(shore.length), across = new Float32Array(shore.length)
  for (let b = 0; b <= N; b++) {
    const z = v * SIZE + b * TERRAIN_STEP - HALF
    const along = clamp(z, 95, 350)
    const axis = 16 * Math.sin(.035 * along + phase) + 5 * Math.cos(.058 * along)
    const width = 27 + 4 * Math.cos(.054 * along + phase) + 13 * (1 - fade(clamp((z - 132) / 62)))
    for (let a = 0; a <= N; a++) {
      const k = b * STRIDE + a, x = u * SIZE + a * TERRAIN_STEP - HALF
      const ripple = 2 * Math.sin(.12*x + .07*z) + 1.1 * Math.sin(.21*z - .16*x)
      const channel = width - Math.hypot(x - axis, z - along)
      const bay = 12 * Math.sin(.039*x + .024*z + phase) + 8 * Math.cos(.047*z - .018*x)
      const lake = 146 + bay - Math.hypot(.95*x, z)
      const island = Math.hypot(x - 55, 1.3*z - 16) - 32 + .32*bay
      shore[k] = clamp(Math.min(Math.max(channel, lake), island) + ripple, -REACH, REACH)
      current[k] = fade(clamp((z - 115) / 58))
      across[k] = x - axis
    }
  }
  return { shore, current, across }
}

// A bent fold runs through the entire range. Slower undulations vary its
// height and split it into shoulders and branching spurs above the valleys.
function mountains(x, z) {
  const bend = 21 * Math.sin(.019 * x + .009 * z - 1.1) + 12 * Math.sin(.032 * x - .011 * z)
  const along = x - .24 * z + 14 * Math.sin(.027 * z + .008 * x)
  const across = z + .19 * x + bend
  const fold = 1.08 - Math.sqrt(.5064 - .5 * Math.cos(.046 * across + 1.25))
  const spur = .5 + .5 * Math.cos(.067 * along + .026 * across)
  const crest = 38 + 11 * Math.sin(.023 * along - .015 * across + .8) + 8 * Math.sin(.037 * across + .052 * along + .75)
  const ribs = Math.sin(.113 * along + .038 * across) * Math.sin(.073 * across - .027 * along)
  return 3 + 8 * spur + fold * (crest + 5 * ribs + 3 * (hash(x, z, 9) - .5))
}

// Wind bends long crests into crescents. Skewing the phase gives each dune
// a long ramp upwind and a short slip face on the sheltered side.
function dunes(x, z) {
  const along = x - .31 * z
  const bend = 14 * Math.sin(.043 * along) + 6 * Math.sin(.071 * x + .019 * z)
  const phase = .071 * (z + .32 * x + bend)
  const swell = .5 + .5 * Math.cos(phase - .41 * Math.cos(phase))
  const height = 10 + 3.8 * Math.sin(.036 * along - .017 * z) + 2.2 * Math.cos(.027 * z)
  return 1.6 + height * swell + 1.3 * Math.sin(.093 * x - .048 * z)
}

// Geography stays fixed as the era changes. Adjacent tiles sample the same
// waves and the same distance to a road, shoreline or mountain on shared edges.
export function makeTerrain(i, j) {
  const kind = biome(i, j)
  if (kind === 'sea' || kind === 'city') return null
  const range = new Uint8Array(9)
  const neighbors = []
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      const k = biome(i + a, j + b)
      if (k === 'ridge') range[4 + a + b * 3] = 1
      if (k !== 'forest' && k !== 'plain') neighbors.push({ x: a * SIZE, z: b * SIZE, k })
    }
  const heights = new Float32Array(STRIDE ** 2)
  const basin = basinAt(i, j)
  const inland = basin && Math.abs(basin.u) <= 2 && basin.v >= -2 && basin.v <= 4
    ? freshwater(basin) : null
  const shore = inland?.shore ?? shoreline(i, j)
  const ridge = range.includes(1)
  const sand = neighbors.some(n => n.k === 'desert') ? new Float32Array(heights.length) : null
  for (let b = 0; b <= N; b++)
    for (let a = 0; a <= N; a++) {
      const u = a * TERRAIN_STEP - HALF, v = b * TERRAIN_STEP - HALF
      const x = i * SIZE + u, z = j * SIZE + v
      let coast = 1, hills = 1, dry = 0
      for (const n of neighbors) {
        const dist = Math.max(0, Math.abs(n.x - u) - HALF, Math.abs(n.z - v) - HALF)
        if (n.k === 'sea' || n.k === 'city') coast = Math.min(coast, dist / 22)
        if (n.k === 'desert') dry = Math.max(dry, 1 - dist / 36)
        else hills = Math.min(hills, dist / 36)
      }
      const wave = Math.sin(.052 * z + .025 * x) + .7 * Math.cos(.061 * x - .034 * z)
      let h = fade(coast) * (1.6 + .78 * wave) + fade(hills) * (5 + 2.9 * wave)
      if (ridge) {
        const sx = Math.sign(u), sz = Math.sign(v) * 3
        const tx = weights[a], tz = weights[b]
        const weight = mix(mix(range[4], range[4 + sx], tx),
          mix(range[4 + sz], range[4 + sx + sz], tx), tz)
        const mask = fade(clamp((weight - .14) / .75)) * fade(coast)
        if (mask) h += mask * mountains(x, z)
      }
      const k = b * STRIDE + a
      if (dry > 0) {
        sand[k] = fade(dry)
        h = mix(h, fade(coast) * dunes(x, z), sand[k])
      }
      // Flatten the whole water-crossing triangle, including its dry corner.
      if (inland) h *= fade(clamp((-shore[k] - 15) / 25))
      else if (shore) h *= fade(clamp((-shore[k] - 3) / 25))
      heights[k] = h
    }
  return { heights, x: i * SIZE - HALF, z: j * SIZE - HALF, ridge, shore, sand, inland }
}

// Same diagonal as the mesh, including on steep slopes and tile edges.
function sample(land, h, x, z) {
  const u = clamp((x - land.x) / TERRAIN_STEP, 0, N), v = clamp((z - land.z) / TERRAIN_STEP, 0, N)
  const a = Math.min(N - 1, Math.floor(u)), b = Math.min(N - 1, Math.floor(v))
  const k = a + b * STRIDE
  const s = u - a, t = v - b
  return s + t <= 1
    ? h[k] * (1 - s - t) + h[k + 1] * s + h[k + STRIDE] * t
    : h[k + STRIDE + 1] * (s + t - 1) + h[k + 1] * (1 - t) + h[k + STRIDE] * (1 - s)
}

export const elevation = (land, x, z) => land ? sample(land, land.heights, x, z) : 0
export const shoreDistance = (grid, x, z) => grid?.shore ? sample(grid, grid.shore, x, z) : -REACH
export const currentAt = (grid, x, z) => grid?.inland ? sample(grid, grid.inland.current, x, z) : -1

export function surfaceKind(tile, x, z) {
  if (!tile?.grid?.shore || tile.age >= 6) return tile?.kind
  const d = shoreDistance(tile.grid, x, z)
  if (tile.grid.inland) {
    if (d <= 0) return tile.kind
    return currentAt(tile.grid, x, z) > .5 ? 'river' : 'lake'
  }
  return d > 0 ? 'sea' : d > -10 || tile.kind === 'sea' ? 'beach' : tile.kind
}

// Stop at the exact ridge even when a frame straddles it. All tile edges,
// grid lines and diagonals lie on multiples of TERRAIN_STEP.
function nextEdge(value, direction) {
  if (Math.abs(direction) < 1e-8) return Infinity
  const u = value / TERRAIN_STEP
  const edge = direction > 0 ? Math.floor(u + 1e-8) + 1 : Math.ceil(u - 1e-8) - 1
  return (edge - u) * TERRAIN_STEP / direction
}

export function terrainStride(x, z, dx, dz, limit) {
  return Math.min(limit, nextEdge(x, dx), nextEdge(z, dz), nextEdge(x + z, dx + dz))
}

// Advance by real travel time. Air is clearance above the local support,
// fall is downward speed. The exact gravity integral is substep independent.
export function advanceHeight(p, support, dt) {
  if (dt <= 0) return 0
  const drop = (p.y - p.air - support) / dt
  const y = p.y - (p.fall + .5 * GRAVITY * dt) * dt
  // Ignore changes in grade that would lift the feet by less than 3.5 cm.
  // On a descending landing retain the slope's velocity to avoid bouncing
  // back into the air on each successive step along the same incline.
  if (y <= support || (!p.air && drop - p.fall < MIN_DROP_SPEED)) {
    // Solve for contact against this triangle's linear slope. Report the
    // vertical speed at that instant, before matching the surface velocity.
    const impact = p.air ? drop + Math.sqrt((p.fall - drop) ** 2 + 2 * GRAVITY * p.air) : 0
    p.y = support
    p.air = 0
    p.fall = Math.max(0, drop)
    return impact
  } else {
    p.y = y
    p.air = y - support
    p.fall += GRAVITY * dt
    return 0
  }
}

export function terrainFaces(land, emit) {
  const points = Array.from(land.heights, (y, i) => ({
    x: land.x + (i % STRIDE) * TERRAIN_STEP, y, z: land.z + Math.floor(i / STRIDE) * TERRAIN_STEP,
    shore: land.shore?.[i] ?? -REACH,
    current: land.inland?.current[i] ?? -1,
    across: land.inland?.across[i] ?? 0,
    sand: land.sand?.[i] ?? 0,
  }))
  for (let b = 0; b < N; b++)
    for (let a = 0; a < N; a++) {
      const k = a + b * STRIDE
      emit(points[k], points[k + STRIDE], points[k + 1])
      emit(points[k + STRIDE + 1], points[k + 1], points[k + STRIDE])
    }
}
