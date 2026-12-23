import * as T from 'three'

export function makeEave(panel = false) {
  const points = []
  for (let side = 0; side < (panel ? 1 : 4); side++) {
    const c = Math.cos((side * Math.PI) / 2),
      s = Math.sin((side * Math.PI) / 2)
    const at = (x, y, z) => [c * x - s * z, y, s * x + c * z]
    const left = at(-0.18, 0.5, 0.18),
      right = at(0.18, 0.5, 0.18)
    const rim = t => at(t * (0.5 + 0.06 * t * t), -0.5 + 0.32 * t * t * t * t, 0.5 + 0.06 * t * t * t * t)
    const under = ([x, y, z]) => [x, y - 0.14, z]
    function face(a, b, c) {
      points.push(...a, ...b, ...c)
      if (panel) points.push(...under(c), ...under(b), ...under(a))
    }
    function lip(a, b) {
      points.push(...a, ...under(a), ...b, ...b, ...under(a), ...under(b))
    }
    for (let i = 0; i < 4; i++) {
      const a = rim(i * 0.5 - 1),
        b = rim(i * 0.5 - 0.5)
      const top = i < 2 ? left : right
      face(a, b, top)
      if (panel) lip(a, b)
      else points.push(...a, 0, -0.5, 0, ...b)
    }
    face(rim(0), right, left)
    face(left, right, [0, 0.5, 0])
    if (panel) {
      lip(rim(1), right)
      lip(right, [0, 0.5, 0])
      lip([0, 0.5, 0], left)
      lip(left, rim(-1))
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  if (panel) g.translate(0, 0, -0.32)
  g.computeVertexNormals()
  return g
}

// Clip each sloping tile to the runner's vertical span. Test the projected
// polygon, including its diagonal edges, against the whole movement step.
export const roofPanel = makeEave(true)
const faces = roofPanel.attributes.position.array
function trim(poly, h, sign) {
  const out = []
  let a = poly.at(-1)
  for (const b of poly) {
    const inside = (b.y - h) * sign >= 0
    if (inside !== (a.y - h) * sign >= 0) out.push(a.clone().lerp(b, (h - a.y) / (b.y - a.y)))
    if (inside) out.push(b)
    a = b
  }
  return out
}
function clipStep(poly, u, v, du, dv, pad) {
  let t = 0,
    end = 1
  function clip(a, b) {
    let lo = Infinity,
      hi = -Infinity
    for (const p of poly) {
      const d = (p.x - u) * a + (p.z - v) * b
      lo = Math.min(lo, d)
      hi = Math.max(hi, d)
    }
    const delta = du * a + dv * b,
      r = pad * (Math.abs(a) + Math.abs(b))
    if (!delta) return lo <= r && hi >= -r
    const x = (lo - r) / delta,
      z = (hi + r) / delta
    t = Math.max(t, Math.min(x, z))
    end = Math.min(end, Math.max(x, z))
    return t <= end
  }
  if (!clip(1, 0) || !clip(0, 1)) return null
  let a = poly.at(-1)
  for (const b of poly) {
    if (!clip(b.z - a.z, a.x - b.x)) return null
    a = b
  }
  return t
}

export function eaveHit(o, p, dx, dz) {
  if (
    o.hit ||
    o.tile.age !== 2 ||
    p.y + 2.1 < (o.y || 0) + o.h ||
    Math.abs(o.x - p.x) > 13 + Math.abs(dx) ||
    Math.abs(o.z - p.z) > 13 + Math.abs(dz)
  )
    return null
  let first = null,
    low = true
  for (const part of o.parts) {
    if (part[0] !== 'eave') continue
    const [, x, y, z, w, h] = part
    const bottom = (p.y - y) / h,
      top = bottom + 1.65 / h
    if (bottom > 0.5 || top < -0.64) {
      low = false
      continue
    }
    for (let side = 0; side < 4; side++) {
      if (low && (o.brokenEaves & (1 << side))) continue
      const c = Math.round(Math.cos((side * Math.PI) / 2)),
        s = Math.round(Math.sin((side * Math.PI) / 2))
      const u = ((p.x - x) * c - (p.z - z) * s) / w,
        v = ((p.x - x) * s + (p.z - z) * c) / w - 0.32
      const du = (dx * c - dz * s) / w,
        dv = (dx * s + dz * c) / w
      if (
        v < -0.32 - 0.3 / w - Math.abs(dv) ||
        v > 0.24 + 0.3 / w + Math.abs(dv) ||
        Math.abs(u) > 0.56 + 0.3 / w + Math.abs(du)
      )
        continue
      for (let i = 0; i < faces.length; i += 9) {
        const points = [0, 3, 6].map(k => new T.Vector3().fromArray(faces, i + k))
        const poly = trim(trim(points, bottom, 1), top, -1)
        if (!poly.length) continue
        const t = clipStep(poly, u, v, du, dv, 0.3 / w)
        if (t !== null && (!first || t < first.t))
          first = { t, side, low, y: Math.max(p.y, Math.min(p.y + 1.65, y)), axis: s ? 'x' : 'z' }
      }
    }
    low = false
  }
  return first
}
