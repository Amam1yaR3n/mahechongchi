import { rigHit, tearSails } from './red-sails.js'
import { BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three'
import { clamp, random, sweep } from './rules.js'
import { impactSplash } from './sea-reptile.js'
import { feedbackAt } from './surface.js'

// One closed half hull, mirrored around the keel's midpoint. A closed cut
// face keeps both halves solid when the camera sees the fractured seam.
function halfHull() {
  const points = [],
    rim = [
      [3, 0],
      [3, 5],
      [2.25, 7.5],
      [0.7, 9],
      [-0.7, 9],
      [-2.25, 7.5],
      [-3, 5],
      [-3, 0],
    ]
  const ring = (y, k) => rim.map(([x, z]) => [x * k, y, z * k])
  const top = ring(0.5, 1),
    bottom = ring(-0.5, 0.83)
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length
    points.push(...bottom[i], ...top[i], ...bottom[j], ...top[i], ...top[j], ...bottom[j])
    if (i && j) points.push(...top[0], ...top[j], ...top[i], ...bottom[0], ...bottom[i], ...bottom[j])
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.computeVertexNormals()
  return g
}
export const shipHull = halfHull()

// Split the original skiff along its midship seam. The single mast
// stays with the aft section, with the sail extending to starboard.
export function fitBoat(o, age) {
  o.halves = [[], []]
  o.damage = 0
  o.h = age ? 11 : 4.06
  for (const a of o.parts) {
    if (a[2] > 2.5 && age) {
      o.halves[1].push(a)
      continue
    }
    for (const i of [0, 1]) {
      const part = a.slice()
      part[6] *= 0.5
      part[3] += (i - 0.5) * part[6]
      o.halves[i].push(part)
    }
  }
  o.contacts = o.halves.map(group =>
    group.flatMap(([, x, y, z, w, h, d]) => {
      const points = []
      for (const u of [-0.5, 0.5])
        for (const v of [-0.5, 0.5])
          for (const t of [-0.5, 0.5]) points.push([x - o.x + u * w, y + v * h, Math.abs(z - o.z + t * d)])
      return points
    }),
  )
}

function boatHit(o, x, y, z, dx, dz) {
  let first = null
  for (const part of o.parts) {
    const [, X, Y, Z, w, h, d] = part
    if (y > Y + h * 0.5 || y + 1.7 < Y - h * 0.5) continue
    const hit = sweep(x, z, dx, dz, { x: X, z: Z, w, d })
    if (hit && (!first || hit.t < first.t))
      first = o.tile.age && Y>2.5 ? {...hit,part:w<1?'mast':'sail',rig:part} : hit
  }
  return first
}

const matrix = new Matrix4(),
  axis = new Vector3(),
  pivot = new Vector3()
function pose(nx, nz, angle, x, y, z, u, v, w) {
  matrix.makeRotationAxis(axis.set(nz, 0, -nx), angle)
  pivot.set(-x, -y, -z).applyMatrix4(matrix)
  return matrix.setPosition(pivot.x + u, pivot.y + v, pivot.z + w)
}
function list(b, parts) {
  for (const a of parts) b.put(...a)
}

function swellPose(o, time) {
  if (!o.swell) return null
  const { start, nx, nz, power } = o.swell
  const t = time - start
  if (t < 0 || t > 2) return null
  const angle = power * Math.sin(t * 8) * Math.exp(-t * 2.2)
  return pose(nx, nz, angle, o.x, 0, o.z, o.x, 0, o.z)
}

export function drawShip(b, o, time) {
  if (o.hit) return
  b.transform = swellPose(o, time)
  for (const group of o.halves) list(b, group)
  if (o.masts) {
    if (o.damage < 2)
      for (const mast of o.masts) {
        if (mast.detached) continue
        list(b, mast.kept)
        if (!o.damage && !mast.holes?.has(mast.torn)) b.put(...mast.torn)
      }
  } else if (o.funnel) {
    if (o.damage < 2) for (const group of o.funnel) list(b, group)
    else b.put('flue', o.x, 5.64, o.z, 3.12, 0.3, 3.12, 0x323949)
  }
  b.transform = null
  if (o.smoke && o.damage < 2) list(b, o.smoke)
}

// Test the hull, deck and upper works separately. The entire
// footprint fits in its home tile (centres are at most 34 units out).
export function shipHit(o, p, dx, dz, time = 0) {
  let { x, y, z } = p
  if (o.hit || y >= o.h || y < -2.8 || Math.abs(x - o.x) > 10 || Math.abs(z - o.z) > 13) return null
  const tilt = swellPose(o, time)
  if (tilt) {
    // Test in the rolling ship's frame, including the height of a torn span.
    tilt.invert()
    pivot.set(x + dx, y, z + dz).applyMatrix4(tilt)
    const endX = pivot.x,
      endZ = pivot.z
    pivot.set(x, y, z).applyMatrix4(tilt)
    x = pivot.x
    z = pivot.z
    y = pivot.y
    dx = endX - x
    dz = endZ - z
  }
  if (o.type === 'boat') return boatHit(o, x, y, z, dx, dz)
  if (y < 2.32) {
    let first = null
    for (const [w, d] of [
      [6.26, 11],
      [5.38, 14.6],
      [3.3, 17.2],
      [1.54, 18.8],
    ]) {
      const hit = sweep(x, z, dx, dz, { x: o.x, z: o.z, w, d })
      if (hit && (!first || hit.t < first.t)) first = hit
    }
    return first
  }
  if (o.masts) return rigHit(o, x, y, z, dx, dz)
  if (y < 5.55) return sweep(x, z, dx, dz, { x: o.x, z: o.z, w: 5.34, d: 11.88 })
  const cabin = y < 7.42 && sweep(x, z, dx, dz, { x: o.x, z: o.z - 3.88, w: 4.29, d: 2.92 })
  const stack = o.damage < 2 && sweep(x, z, dx, dz, { x: o.x, z: o.z, w: 3, d: 3 })
  return cabin && (!stack || cabin.t < stack.t) ? cabin : stack ? {...stack,part:'funnel'} : null
}

function spray(wave, world, x, z, nx, nz, strength, reduced) {
  const tile = world.at(x, z)
  if (!tile) return
  const surface = feedbackAt(tile, x, z, world.age)
  if (surface?.liquid)
    impactSplash(
      wave,
      world,
      x,
      z,
      Math.atan2(nx, nz),
      'side',
      strength * (reduced ? 0.42 : 1),
      reduced,
      random(x * 31, z * 55),
    )
  else wave.impacts.dust.burst(x, world.height(x, z), z, nx, nz, -nz, nx, 5, surface, strength, reduced, 'impact')
  return !!surface?.liquid
}

// Direct hits and fast fronts can skip stages. Only release attached parts.
export function shipRigSounds(type, previous, stage, onBreak, distance = 0, side = 0) {
  if (!onBreak || previous >= 2 || type === 'boat') return
  if (type === 'sailboat' && !previous)
    onBreak('sail', distance, side, stage === 1 ? 1 : stage === 2 ? .66 : .48)
  if (stage >= 2)
    onBreak(type === 'sailboat' ? 'mast' : 'funnel', distance, side, stage === 2 ? 1 : .59)
}

export function breakShip(wave, world, o, stage, p, nx, nz, dx, dz, reduced, point = null) {
  const previous = o.damage
  const local=point?.part
  if (local ? o.hit || previous>=2 : stage<=previous) return
  const r = random(o.x * 67 + stage, o.z * 43)
  const power = (reduced ? 0.55 : 1) * (0.84 + 0.35 * clamp(p.v / 90))
  const drift = Math.min(15, p.v * 0.22) * power
  if (point?.rig) {
    // The skiff keeps its single mast and sail in the aft half.
    const removed=o.parts.filter(a=>a===point.rig || (local==='mast' && a[2]>2.5))
    for(const a of removed) {
      const [,x,y,z,w,h,d,color]=a
      const cloth=w>1, n=cloth ? (reduced?2:6) : 1
      for(let i=0;i<n;i++) {
        const u=(i+.5)/n-.5, kick=(8+u*7)*power
        wave.chip(x+u*w,y,z,nx*kick+dx*drift,(5+r()*5)*power,nz*kick+dz*drift,
          w/n,h,d,color,r,0,cloth?'sailCloth':'box',!cloth,cloth)
      }
    }
    o.parts=o.parts.filter(a=>!removed.includes(a))
    fitBoat(o,o.tile.age)
    if(local==='mast') o.h=2.445
    return
  }
  if (local==='sail') {
    tearSails(wave,o,nx,nz,dx,dz,drift,power,r,reduced,point)
    return
  }
  if (o.masts && !previous && !local) {
    tearSails(wave, o, nx, nz, dx, dz, drift, power, r, reduced)
    o.damage = 1
  }
  if (stage === 1) {
    o.swell = { start: wave.time, nx, nz, power: 0.28 * power }
    spray(wave, world, o.x - nx * 3, o.z - nz * 4, nx, nz, 0.32, reduced)
    return
  }
  // Capture the attitude once so a break during a roll starts exactly
  // where the still-attached cabin or funnel was on the previous frame.
  const initial = swellPose(o, wave.time)?.clone()
  function release(kind, i, sign) {
    const hull = kind === 'hull'
    const mast = kind === 'mast' ? o.masts[i] : null
    const y = mast ? mast.y : hull ? 1 : 7.6 + i * 4.15,
      z = mast ? mast.z : o.z + (hull ? sign * (o.contacts ? 2.75 : 4.5) : 0)
    const body = wave.bodies[wave.bodyIndex++ % wave.bodies.length]
    const push = power * (hull ? (point ? 20 : 9) + i * 2 : 10 + i * 7)
    pivot.set(o.x, y, z)
    if (initial) pivot.applyMatrix4(initial)
    const kick = point ? sign : 1
    Object.assign(body, {
      o,
      kind,
      i,
      age: 0,
      life: 2.4,
      landed: false,
      reduced,
      initial,
      x: pivot.x,
      y: pivot.y,
      z: pivot.z,
      x0: pivot.x,
      y0: pivot.y,
      z0: pivot.z,
      nx: nx * kick,
      nz: nz * kick,
      vx: dx * drift + nx * push * kick,
      vz: dz * drift + nz * push * kick + (hull ? sign * 6 * power : 0),
      vy: power * (hull ? 10 + i * 2 : 5 + i * 4),
      spin: power * (mast ? 1.65 + i * 0.52 : hull ? 2.3 + i * 0.67 : 3.2 + i * 1.48),
      angle: 0,
    })
  }
  if (previous < 2 && o.type !== 'boat') {
    if (o.masts) {
      for (const [i,mast] of o.masts.entries()) {
        if (mast.detached || (local && mast!==point.mast)) continue
        if (local && !previous && !mast.holes?.has(mast.torn)) mast.kept.push(mast.torn)
        release('mast',i,i?1:-1)
        mast.detached=true
      }
      o.h = Math.max(5.04,...o.masts.map(m=>m.detached?0:m.top))
    } else {
      for (let i = 0; i < 2; i++) release('funnel', i, 1)
      o.h = 7.42
    }
  }
  if (stage === 3) {
    for (let i = 0; i < 2; i++) release('hull', i, i ? 1 : -1)
    o.hit = true
    wave.record?.(o)
    spray(wave, world, point?.x ?? o.x, point?.z ?? o.z, nx, nz, 0.68, reduced)
  }
  const { x, y, z } = point ?? { x: o.x, y: stage === 2 ? 6 : 2.7, z: o.z }
  if (o.funnel && !reduced) wave.impacts.sparks.burst(x, y, z, dx, dz, drift, 1, true, false)
  for (let i = 0; i < (reduced ? 5 : stage === 2 ? 16 : 38); i++) {
    const kick = (point && i % 2 ? -1 : 1) * (4 + r() * 19) * power
    const size = 0.13 + r() ** 2 * 0.84
    const chip = wave.chip(
      x,
      y + r() * 1.6,
      o.masts && stage === 2 ? (point?.mast ?? o.masts[i % 2]).z : z,
      dx * drift + nx * kick,
      r() * 17 * power,
      dz * drift + nz * kick,
      size,
      size * 0.35,
      size * (o.funnel ? 1.6 : 2.6),
      i % 3 ? 0xe0b57b : o.funnel ? 0x424556 : 0x934222,
      r,
      0,
      o.funnel && stage === 3 && i % 4 === 0 ? 'shard' : 'box',
    )
    chip.bounce = false
  }
  if (local!=='mast' || o.masts.every(m=>m.detached)) o.damage = stage
  world.dirty = true
}

export function passShip(wave, world, o, p, nx, nz, dx, dz, mach, front, lead, distance, reach, reduced) {
  if (front < lead * 0.05 || p.age !== o.tile.age) return
  const stage =
    mach >= 10 && front > lead * 0.42 && distance <= reach * 0.84
      ? 3
      : mach >= 3 && front > lead * 0.22
        ? o.type === 'boat'
          ? 3
          : 2
        : 1
  if (stage === 1 && o.swell && wave.time - o.swell.start < 2) return
  if (stage <= o.damage) return
  breakShip(wave, world, o, stage, p, nx, nz, dx, dz, reduced)
  return stage
}

export function fallShip(wave, world, body, p, onBreak) {
  const { age: t, o, kind, nx, nz } = body
  const hull = kind === 'hull'
  if (body.landed) {
    const depth = t - body.landedAt
    const drift = (1 - Math.exp(-7 * depth)) / 7
    body.x = body.entryX + body.vx * drift
    body.z = body.entryZ + body.vz * drift
    body.y = body.waterline - 3 * depth - 15 * depth * depth
    body.angle = body.entryAngle + body.spin * 0.32 * depth
    return
  }
  body.x = body.x0 + t * body.vx
  body.y = body.y0 + t * (body.vy - 17 * t)
  body.z = body.z0 + t * body.vz
  body.angle = body.spin * t
  if (34 * t < body.vy) return
  // The lower rail or rim meets the water before the centre of mass.
  const transform = piecePose(body)
  let low = Infinity,
    X = body.x,
    Z = body.z
  const mast = kind === 'mast' ? o.masts[body.i] : null
  const contacts =
    o.contacts?.[body.i] ??
    (mast ? mast.contacts : hull ? (o.masts ? woodenContacts[body.i] : hullContacts) : funnelContacts)
  for (const [u, v, w] of contacts) {
    if (mast) pivot.set(o.x + u, v, mast.z + w)
    else pivot.set(o.x + u, hull ? v : 7.6 + body.i * 4.15 + v, o.z + (body.i ? 1 : -1) * w)
    pivot.applyMatrix4(transform)
    const height = pivot.y - world.height(pivot.x, pivot.z)
    if (height < low) {
      low = height
      X = pivot.x
      Z = pivot.z
    }
  }
  if (low > 0) return
  body.landed = true
  body.landedAt = t
  body.entryX = body.x
  body.entryZ = body.z
  body.waterline = body.y
  body.entryAngle = body.angle
  body.life = t + 0.84
  const liquid = spray(wave, world, X, Z, nx, nz, hull ? 1 : 0.51, body.reduced)
  if (onBreak && liquid != null) {
    const dx = X - p.x, dz = Z - p.z
    const side = dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw)
    const sound = liquid ? (hull ? o.type : kind) + 'Entry' : o.funnel ? 'steelKnock' : 'knock'
    const weight = hull ? (o.type === 'boat' ? .74 : 1) : (o.hit ? .52 : .81)
    onBreak(sound, Math.hypot(dx, dz, world.height(X, Z) - p.y), side, weight)
  }
}

const keelContacts = []
const hullContacts = [],
  funnelContacts = []
for (const side of [-1, 1]) {
  keelContacts.push(
    [side * 2.4, -1, 0],
    [side * 2.4, -1, 5],
    [side * 0.6, -1, 8],
    [side * 3, 2, 0],
    [side * 3, 2, 5],
  )
  hullContacts.push([side * 2.6, 5.4, 5.9], [side * 2.6, 5.4, 0])
  for (const end of [-2, 2]) funnelContacts.push([side * 1.5, end, 0], [0, end, side * 1.5])
}

hullContacts.push(...keelContacts)
const woodenContacts = [
  [...keelContacts, [-0.83, 3.62, 8.4], [0.83, 3.62, 8.4]],
  [...keelContacts, [-2.28, 4.8, 7.98], [2.28, 4.8, 7.98]],
]

function piecePose(body) {
  const { x, y, z, x0, y0, z0, nx, nz, angle, initial } = body
  const transform = pose(nx, nz, angle, x0, y0, z0, x, y, z)
  return initial ? transform.multiply(initial) : transform
}

export function drawShipPiece(b, body) {
  const { o, nx, nz, kind, i, age } = body
  b.transform = piecePose(body)
  list(b, kind === 'hull' ? o.halves[i] : kind === 'mast' ? o.masts[i].kept : o.funnel[i])
  b.transform = null
  if (kind === 'funnel' && i === 1 && age < 1.05) {
    for (const [, X, Y, Z, w, , , color, yaw] of o.smoke) {
      const size = w * clamp(1 - age * (1.64 - 0.14 * yaw))
      if (size > 0.04) b.put('smoke', X + nx * age * 8, Y + age * 4, Z + nz * age * 8, size, size, size, color, yaw)
    }
  }
}
