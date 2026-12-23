import { random, sweep } from './rules.js'

// Slice a tilted box against the vertical span of the runner. In particular,
// the lower end of a lamp arm must not make its raised tip solid below it.
function boxHit(a, p, dx, dz) {
  const [, x, y, z, w, h, d, , , , rz = 0] = a
  const c = Math.cos(rz),
    s = Math.sin(rz)
  const extent = (Math.abs(s) * w + c * h) * 0.5
  if (p.y > y + extent || p.y + 1.65 < y - extent) return null
  let lo = -w / 2,
    hi = w / 2
  if (s) {
    const bottom = (p.y - y - (h * c) / 2) / s,
      top = (p.y + 1.65 - y + (h * c) / 2) / s
    lo = Math.max(lo, Math.min(bottom, top))
    hi = Math.min(hi, Math.max(bottom, top))
    if (lo > hi) return null
  }
  const hit = sweep(p.x, p.z, dx, dz, { x: x + (lo + hi) * c * 0.5, z, w: (hi - lo) * c + h * Math.abs(s), d })
  return hit && { ...hit, y: Math.max(p.y, Math.min(p.y + 1.65, y)) }
}
export function lampHit(o, p, dx, dz) {
  if (o.hit || Math.abs(p.x - o.x) > 5.1 + Math.abs(dx) || Math.abs(p.z - o.z) > 1 + Math.abs(dz)) return null
  let first = null
  for (const a of o.parts) {
    if (a[0] !== 'box') continue
    const hit = boxHit(a, p, dx, dz)
    if (hit && (!first || hit.t < first.t)) first = hit
  }
  return first
}

// Punching through the ground floor can leave a complete roof above it.
function attached(o) {
  return o.antenna && !(o.damage >= 2) && (!o.hit || o.roof)
}
export function antennaHit(o, p, dx, dz) {
  if (!attached(o)) return null
  return boxHit(o.antenna, p, dx, dz)
}
export function snapAntenna(world, o, p, nx, nz, dx, dz, reduced) {
  if (!attached(o)) return
  const [, x, y, z, w, h, d, color] = o.antenna
  const wave = world.pressure,
    r = random(x * 21, z * 53),
    force = reduced ? 0.52 : 1
  const piece = wave.chip(
    x,
    y,
    z,
    (dx * 8 + nx * 14) * force,
    8 * force,
    (dz * 8 + nz * 14) * force,
    w,
    h,
    d,
    color,
    r,
    0,
    'box',
    true,
  )
  piece.turn = force * (4 + r() * 2)
  piece.life = 2.2
  if (!reduced) wave.impacts.sparks.burst(x, y - h * 0.5, z, dx, dz, p.v, 0.58, true, false)
  o.parts = o.parts.filter(a => a !== o.antenna)
  o.antenna = null
  world.dirty = true
}
