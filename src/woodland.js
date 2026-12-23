import { SIZE, clamp, random } from './rules.js'
import { elevation, TERRAIN_STEP } from './terrain.js'

const needles = [0x205445, 0x376842, 0x306654, 0x4c763e, 0x68853f, 0x32605a]
const granite = [0x786965, 0x847267, 0x6c6666, 0x998274, 0x605963]

const cells = SIZE / TERRAIN_STEP
const stride = cells + 1

// Sample the existing heightfield once when streaming a mountain tile.
// A shuffled grid bounds the work and spreads the budget over the whole tile.
export function woodland(tile) {
  const { land, age, i, j } = tile
  // Keep the placement sequence stable when snow replaces the summer colours.
  const r = random(i + 364, j - 107)
  const rubble = random(i - 917, j + 83)
  const heights = land.heights
  const ice = age === 3, barren = age >= 5
  const forest = tile.kind === 'forest'
  const treeLimit = forest ? 66 : 56
  const rockLimit = forest ? 13 : 24
  let trees = 0, rocks = 0, details = 0

  function place(type, x, z, y, width, h, color, part) {
    tile.objects.push({
      type, x, y, z, w: width, h, d: width, color, variety: type === 'tree' ? 'fir' : undefined,
      hit: false, tile, parts: [part],
    })
  }
  const count = cells * cells
  const start = Math.floor(r() * count)
  for (let n = 0; n < count; n++) {
    const cell = (start + n * 89) % count
    const a = cell % cells, b = Math.floor(cell / cells)
    const u = .11 + .78 * r(), v = .11 + .78 * r()
    const x = land.x + (a + u) * TERRAIN_STEP, z = land.z + (b + v) * TERRAIN_STEP
    const y = elevation(land, x, z)
    // Use the gradient of the actual supporting triangle. Estimate shelter
    // from the four neighbors of the closest interior grid point.
    const k = b * stride + a
    const corner = heights[u + v <= 1 ? k : k + stride + 1]
    const dx = heights[k + 1] - corner, dz = heights[k + stride] - corner
    const slope = Math.sqrt(dx * dx + dz * dz) / TERRAIN_STEP
    const q = clamp(Math.round(a + u), 1, cells - 1) + clamp(Math.round(b + v), 1, cells - 1) * stride
    const bowl = heights[q - 1] + heights[q + 1] + heights[q - stride] + heights[q + stride] - 4 * heights[q]
    const hollow = clamp(bowl * .105, -.35, .35)
    // World-space patches cross tile boundaries. Shelter favours concave
    // ground, while exposed shoulders and cliffs break up the tree line.
    const patch = .48 + .32 * Math.sin(.117 * x - .064 * z) + .27 * Math.sin(.056 * x + .137 * z)
    const low = clamp((40 - y) / 30)
    const gentle = clamp((1.04 - slope) / .69)
    const cover = low * gentle * clamp(patch + hollow + (forest ? .05 : .15))
    if (!barren && trees < treeLimit && r() < cover * .79) {
      const h = (3.6 + 5.6 * r()) * (.58 + .5 * low) * (age === 4 ? 1.35 : 1)
      const w = h * (.36 + .34 * r())
      const tone = r()
      const c = ice ? 0xc0dce2 : tone < .12 && patch > .68 ? 0xc78d39 : needles[Math.floor(tone * needles.length)]
      place('tree', x, z, y, .64, h, c, ['fir', x, 0, z, w, h, w, c, r() * Math.PI])
      trees++
    } else if (rocks < rockLimit && r() < .042 + .13 * (1 - gentle) + .08 * (1 - low)) {
      const h = (.52 + 2.35 * r() ** 2) * (1.32 - .4 * low)
      const tone = granite[Math.floor(r() * granite.length)]
      const c = ice ? 0x96b6cb : barren ? 0x4c3035 : tone
      const width = h * (1.34 + 1.08 * r()), angle = r() * Math.PI
      place('rock', x, z, y, h * 1.3, h, c,
        ['stone', x, h * .1, z, width, h * 1.46, h * 1.27, c, angle, r() * .74])
      // Small chips hug the same outcrop, without extra collision boxes.
      if (h > 1.35 && details < 20) {
        const dist = (.34 + rubble() * .25) * width * (rubble() < .5 ? 1 : -1)
        const X = x + Math.cos(angle) * dist, Z = z - Math.sin(angle) * dist
        const size = h * (.23 + rubble() * .31)
        if (X > land.x && X < land.x + SIZE && Z > land.z && Z < land.z + SIZE) {
          tile.props.push(['stone', X, 0, Z, size * 1.9, size * 1.45, size, c, angle + .4])
          details++
        }
      }
      rocks++
    } else if (details < 20 && age !== 6 && r() < .1 + cover * .32) {
      const shrub = !barren && r() < cover * 1.6
      const h = .28 + r() * (shrub ? .85 : .56)
      const tone = shrub ? (r() < .5 ? 0x648632 : 0x93a642) : 0x927d68
      const c = ice ? 0xaccbda : tone
      tile.props.push([shrub ? 'shrub' : 'stone', x, h * .18, z, h * 1.75, h, h * 1.4, c, r() * Math.PI])
      details++
    }
    if ((barren || trees === treeLimit) && rocks === rockLimit && (age === 6 || details === 20)) break
  }
}
