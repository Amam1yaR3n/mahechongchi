import { random, sweep } from './rules.js'

// These exact boxes are shared by the static batch and the second pass.
function posts(o) {
  if (!o.posts) {
    o.posts = []
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        o.posts.push({
          x: o.x + sx * (o.w * 0.5 - 0.68),
          z: o.z + sz * (o.d * 0.5 - 0.68),
          w: 1.36,
          d: 1.36,
          hit: false,
        })
      }
  }
  return o.posts
}
export function drawPosts(b, o) {
  for (const post of posts(o)) if (!post.hit) b.put('box', post.x, 3.5, post.z, post.w, 7, post.d, 0x47485b)
}

export function remnantHit(o, p, dx, dz) {
  if (!o.hit || o.damage === 3 || !o.roof || o.tile.age !== 0 || p.y >= o.h - 0.02) return null
  let first = null
  if (p.y + 1.65 >= 7) {
    if (o.damage !== 2) return sweep(p.x, p.z, dx, dz, o)
    // The stripped tower retains a core, narrow uprights and floor slabs.
    const spacing = o.roof / Math.ceil(o.roof / 3.4)
    const nextFloor = Math.max(1, Math.ceil((p.y - 7) / spacing))
    const slab = 7 + spacing * nextFloor - 0.36 <= p.y + 1.65
    const scale = slab ? 0.96 : 0.56
    first = sweep(p.x, p.z, dx, dz, { x: o.x, z: o.z, w: o.w * scale, d: o.d * scale })
    if (!slab)
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const hit = sweep(p.x, p.z, dx, dz, {
            x: o.x + sx * o.w * 0.41,
            z: o.z + sz * o.d * 0.41,
            w: 0.56,
            d: 0.56,
          })
          if (hit && (!first || hit.t < first.t)) first = hit
        }
    if (p.y >= 7) return first
  }
  for (const post of posts(o)) {
    if (post.hit) continue
    const hit = sweep(p.x, p.z, dx, dz, post)
    if (hit && (!first || hit.t < first.t)) first = { ...hit, post }
  }
  return first
}
export function breakRemnant(world, o, hit, p, dx, dz, reduced) {
  const wave = world.pressure
  if (o.damage === 3 || hit.post?.hit) return
  if (!hit.post) {
    wave.breakTower(o, 3, -dz, dx, dx, dz, reduced, p.v)
    world.dirty = true
    return
  }
  const post = hit.post
  post.hit = true
  const r = random(post.x * 37, post.z * 57)
  for (let i = 0; i < (reduced ? 5 : 21); i++) {
    const speed = (reduced ? 0.49 : 1) * (4 + r() * 16),
      kick = (i % 2 ? -1 : 1) * speed
    wave.fragment(
      post.x,
      0.2 + r() * 6.6,
      post.z,
      dx * speed - dz * kick,
      3 + r() * speed,
      dz * speed + dx * kick,
      0.22 + r() * 0.78,
      'stone',
      0x777986,
      i,
      r,
      0,
    )
  }
  if (posts(o).filter(a => a.hit).length >= 2) wave.breakTower(o, 3, -dz, dx, dx, dz, reduced, p.v)
  world.dirty = true
}
