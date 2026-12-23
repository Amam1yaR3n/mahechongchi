import { BufferGeometry, Float32BufferAttribute } from 'three'
import { sweep } from './rules.js'

// One span between bamboo battens. The corners stay tied to the spars.
const taper = 0.92
function cloth() {
  const points = [],
    triangles = []
  for (let j = 0; j <= 6; j++) {
    const v = j / 6
    for (let i = 0; i <= 8; i++) {
      const u = i / 8 - 0.5,
        k = points.length / 3
      points.push(u * (1 - (1 - taper) * v), v - 0.5, Math.sin(v * Math.PI) * (1 - 2 * u * u))
      if (i < 8 && j < 6) triangles.push(k, k + 1, k + 9, k + 9, k + 1, k + 10)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setIndex(triangles)
  g.computeVertexNormals()
  return g
}
export const sailCloth = cloth()
const wood = 0x562c28,
  gold = 0xf6ba57,
  red = 0xd74e29
function rig(x, z, side) {
  const tall = side < 0,
    top = tall ? 21 : 16,
    count = tall ? 6 : 5,
    base = tall ? 5 : 5.65
  const span = (top - 0.84 - base) / count,
    yaw = tall ? 0.86 : 1.04,
    c = Math.cos(yaw),
    s = Math.sin(yaw)
  const kept = [],
    panels = [],
    contacts = [
      [0, 2.32, 0],
      [0, top, 0],
    ]
  const y = (top + 2.32) / 2
  kept.push(['flue', x, y, z, 0.46, top - 2.32, 0.46, wood], ['flue', x, top - 0.32, z, 0.59, 0.44, 0.59, gold])
  const X = x + 0.22 * s,
    Z = z + 0.22 * c
  for (let i = 0; i <= count; i++) {
    const w = (tall ? 11.6 : 9.5) * taper ** i,
      h = base + span * i
    kept.push(['box', X, h, Z, w + 0.43, 0.13, 0.16, 0x723523, yaw])
    for (const sign of [-1, 1]) {
      const u = sign * (w / 2 + 0.15)
      contacts.push([X - x + u * c, h, Z - z - u * s])
      kept.push(['box', X + u * c, h, Z - u * s, 0.2, 0.2, 0.2, gold, yaw])
    }
    if (i === count) break
    const panel = ['sailCloth', X, h + span / 2, Z, w, span, 0.52, i % 2 ? red : 0xeb502a, yaw]
    panels.push(panel)
    if (i !== (tall ? 3 : 1)) kept.push(panel)
  }
  const torn = panels[tall ? 3 : 1]
  return { z, y, top, c, s, kept, torn, panels, contacts }
}

export function sailboatModel(x, z) {
  const halves = [],
    masts = []
  for (const side of [-1, 1]) {
    const group = [],
      yaw = side < 0 ? Math.PI : 0
    const box = (u, y, v, w, h, d, color) => group.push(['box', x + u, y, z + v * side, w, h, d, color])
    const hull = (y, w, h, color) => group.push(['shipHull', x, y, z, w, h, w, color, yaw])
    hull(-0.27, 0.97, 1.55, wood)
    hull(1.23, 1, 1.58, 0x97432a)
    hull(2.16, 1.045, 0.32, 0xe2ae64)
    for (const sign of [-1, 1]) {
      box(sign * 2.95, 1.68, 2.47, 0.1, 0.13, 4.94, gold)
      box(sign * 2.9, 3.09, 2.58, 0.16, 0.16, 5.16, wood)
      for (const v of [0.22, 1.81, 3.44, 5.03]) box(sign * 2.9, 2.7, v, 0.14, 0.8, 0.14, red)
    }
    if (side > 0) {
      box(0, 3.44, 6.28, 3.64, 2.24, 2.72, wood)
      box(0, 3.65, 6.28, 3.7, 1, 2.78, 0xffad4e)
      for (let i = -2; i <= 2; i++) box(i * 0.78, 3.6, 7.69, 0.14, 1.6, 0.12, wood)
      box(0, 4.63, 6.28, 4.56, 0.35, 3.4, 0x273c46)
      box(0, 4.92, 6.28, 3.8, 0.24, 2.7, 0x3b5656)
    } else {
      box(0, 2.58, 7.6, 2.24, 0.5, 2.2, wood)
      box(0, 3.06, 8.39, 1.52, 0.52, 0.56, red)
      box(0, 3.47, 8.39, 1.66, 0.3, 0.65, gold)
    }
    halves.push(group)
    masts.push(rig(x, z + side * 4.5, side))
  }
  return { halves, masts, parts: [...halves.flat(), ...masts.flatMap(m => [...m.kept, m.torn])] }
}

export function rigHit(o, x, y, z, dx, dz) {
  let first = null
  function check(hit, mast, panel) {
    if (hit && (!first || hit.t < first.t))
      first = mast ? {...hit,part:panel?'sail':'mast',mast,panel} : hit
  }
  if (y < 5.04) check(sweep(x, z, dx, dz, { x: o.x, z: o.z + 6.28, w: 4.56, d: 3.4 }))
  if (y < 3.62) check(sweep(x, z, dx, dz, { x: o.x, z: o.z - 8, w: 1.8, d: 1.6 }))
  if (y < 3.17)
    for (const sign of [-1, 1]) check(sweep(x, z, dx, dz, { x: o.x + sign * 2.9, z: o.z, w: 0.16, d: 10.32 }))
  if (o.damage < 2)
    for (const mast of o.masts) {
      if (mast.detached || y >= mast.top) continue
      check(sweep(x, z, dx, dz, { x: o.x, z: mast.z, w: 0.46, d: 0.46 }),mast)
      const { c, s } = mast
      for (const panel of mast.panels) {
        const [, X, Y, Z, w, h, d] = panel
        if (Math.abs(y - Y) > h / 2 + 0.07) continue
        const edge = Math.abs(y - Y) >= h / 2 - 0.07
        if (!edge && (mast.holes?.has(panel) || (o.damage && panel === mast.torn))) continue
        const v = (y - Y) / h + 0.5
        const u = (x - X) * c - (z - Z) * s
        const bow = edge ? 0 : d * Math.sin(Math.PI * v) * (1 - 2 * (u / w) ** 2)
        check(
          sweep(u, (x - X) * s + (z - Z) * c, dx * c - dz * s, dx * s + dz * c, {
            x: 0,
            z: bow,
            w: w * (1 - (1 - taper) * v) + (edge ? 0.43 : 0),
            d: edge ? 0.16 : 0.1,
          }), mast, edge ? null : panel,
        )
      }
    }
  return first
}

export function tearSails(wave, o, nx, nz, dx, dz, drift, power, r, reduced, hit) {
  for (const mast of o.masts) {
    if (mast.detached || (hit && hit.mast!==mast)) continue
    const panel=hit?.panel ?? mast.torn
    if (mast.holes?.has(panel)) continue
    if (hit) {
      mast.holes ??= new Set()
      mast.holes.add(panel)
      mast.kept=mast.kept.filter(a=>a!==panel)
    }
    const [, x, y, z, w, h, d, color, yaw] = panel
    const n = reduced ? 2 : 5
    for (let i = 0; i < n; i++) {
      const u = w * ((i + 0.5) / n - 0.5),
        kick = power * (8 + r() * 9)
      const strip = wave.chip(
        x + u * mast.c,
        y,
        z - u * mast.s,
        nx * kick + dx * drift,
        power * (2 + r() * 6),
        nz * kick + dz * drift,
        w / n,
        h,
        d,
        color,
        r,
        0,
        'sailCloth',
        false,
        true,
      )
      strip.yaw = yaw
      strip.spin = 0
      strip.turn *= power * 0.72
      strip.life = 1.4 + r() * 0.7
    }
  }
}
