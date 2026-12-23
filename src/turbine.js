import { Matrix4, Vector3 } from 'three'
import { clamp, random, sweep } from './rules.js'
import { feedbackAt } from './surface.js'
import { impactSplash } from './sea-reptile.js'

// Keep the landmark seed and part order. Only attached blades need a new
// transform each frame. Collisions and rendering share the world clock.
export function makeTurbine(tile, x, y, z, parts) {
  const [, shaft, head, hub, ...blades] = parts
  return {
    type: 'turbine',
    tile,
    x,
    y,
    z,
    w: 4,
    d: 4,
    h: shaft[5],
    color: shaft[7],
    parts,
    head,
    hub,
    blades,
    yaw: head[8],
    span: blades[0][5],
    damage: 0,
    hit: false,
  }
}

const angleAt = (blade, clock = 0) => blade[10] + clock * 0.84
const missing = (o,i) => ((o.lostBlades ?? (o.damage ? 1 : 0)) & (1<<i)) !== 0

export function drawTurbine(b, o) {
  if (o.hit) {
    b.put('rock', o.x, o.y - 0.32, o.z, 3.8, 1.06, 3.8, 0x52536a)
    b.put('flue', o.x, o.y + 0.31, o.z, 2, 0.34, 2, 0x8995a4)
    b.put('flue', o.x, o.y + 0.49, o.z, 1.68, 0.06, 1.68, 0x323d4c)
    return
  }
  for (let i = 0; i < 3; i++) b.put(...o.parts[i])
  if (o.damage < 2) b.put(...o.hub)
  else b.put('flue', o.hub[1], o.hub[2], o.hub[3], 1.22, 0.55, 1.22, 0x4f5668, o.yaw, Math.PI / 2)
}

export function drawRotor(b, o, clock) {
  if (o.damage >= 2) return
  const [, x, y, z] = o.hub
  for (let i = 0; i < 3; i++)
    if (!missing(o,i)) b.put('blade', x, y, z, o.span, o.span, o.span, o.blades[i][7], o.yaw, 0, angleAt(o.blades[i], clock))
}

// Sample the short travel segment (at most .9 units) against just the
// portion of the blade at runner height. Empty gaps remain passable.
function bladeHit(o, p, dx, dz) {
  const [, x, y, z] = o.hub,
    span = o.span
  const cos = Math.cos(o.yaw),
    sin = Math.sin(o.yaw)
  for (let i = 0; i < 3; i++) {
    if (missing(o,i)) continue
    const angle = angleAt(o.blades[i], p.world),
      u = -Math.sin(angle),
      v = Math.cos(angle)
    const a = (p.y - 0.35 - y) / (v || 1e-9),
      b = (p.y + 2.1 - y) / (v || 1e-9)
    const lo = Math.max(0, Math.min(a, b)),
      hi = Math.min(span, Math.max(a, b))
    if (lo > hi) continue
    for (let j = 0; j <= 2; j++) {
      const t = j * 0.5,
        X = p.x + dx * t - x,
        Z = p.z + dz * t - z
      const r = clamp((X * cos - Z * sin) / (u || 1e-9), lo, hi)
      if (Math.hypot(X - r * u * cos, Z + r * u * sin) < 0.38 + 0.063 * span - 0.051 * r)
        return { t, axis: Math.abs(dx) > Math.abs(dz) ? 'x' : 'z', blade:i }
    }
  }
  return null
}

// Test neighbouring rotors as well. The tip can extend past a riverbank
// tile even when the concrete foundation sits entirely on dry ground.
export function turbineHit(turbines, p, dx, dz) {
  let first = null
  for (const o of turbines) {
    if (o.hit || Math.abs(o.x - p.x) > o.span + 4 || Math.abs(o.z - p.z) > o.span + 4) continue
    const height = p.y - o.y
    if (height < -5.8 || height > o.h + o.span + 1) continue
    let hit = null
    if (height < o.h + 1) {
      const width = height < 2 ? 4 : height < o.h - 2.8 ? 1.68 : 3.7
      hit = sweep(p.x, p.z, dx, dz, { x: o.x, z: o.z, w: width, d: width })
    }
    if (o.damage < 2 && Math.abs(height + 0.9 - o.h) < 2) {
      const hub = sweep(p.x, p.z, dx, dz, { x: o.hub[1], z: o.hub[3], w: 2.2, d: 2.2 })
      if (hub && (!hit || hub.t < hit.t)) hit = { ...hub, part: 'rotor' }
    }
    if (o.damage < 2 && height > o.h - o.span - 2.8) {
      const rotor = bladeHit(o, p, dx, dz)
      if (rotor && (!hit || rotor.t < hit.t)) hit = { ...rotor, part: 'blade' }
    }
    if (hit && (!first || hit.t < first.t)) first = { ...hit, o }
  }
  return first
}

function scatter(wave, x, y, z, nx, nz, force, reduced, ground) {
  const r = random(x * 67 + y, z * 79)
  for (let i = 0; i < (reduced ? 5 : 21); i++) {
    const side = (r() - 0.5) * 26 * force,
      out = (4 + r() * 12) * force
    const size = 0.16 + r() ** 2 * 0.81
    wave.fragment(
      x,
      y,
      z,
      nx * out - nz * side,
      r() * 14 * force,
      nz * out + nx * side,
      size,
      ground ? 'stone' : 'panel',
      ground ? 0x64667a : i % 3 ? 0xe6eef6 : 0x4e596a,
      i,
      r,
      y - 1,
    )
  }
}

function strikeSurface(wave, world, x, z, nx, nz, force, reduced) {
  const floor = world.height(x, z),
    surface = feedbackAt(world.at(x, z), x, z, 0)
  if (surface?.liquid) {
    impactSplash(wave, world, x, z, Math.atan2(nx, nz), 'belly', force * (reduced ? 0.4 : 1), reduced, random(x, z))
  } else {
    wave.impacts.dust.burst(x, floor, z, nx, nz, -nz, nx, 8, surface, force * 1.7, reduced, 'impact')
    scatter(wave, x, floor + 0.24, z, nx, nz, force, reduced, true)
  }
  return surface?.liquid
}

// A detached blade pivots about its own centre. The paired blades turn
// with their hub. All pieces keep their exact release phase through rewind.
export function breakTurbine(wave, world, o, stage, p, nx, nz, dx, dz, reduced, point = null) {
  const previous = o.damage
  const blade=point?.blade
  if (blade!=null ? previous>=2 || missing(o,blade) : stage<=previous) return
  const r = random(o.x * 37, o.z * 51)
  const power = (reduced ? 0.48 : 1) * (0.8 + 0.45 * clamp(p.v / 100))
  const speed = Math.min(27, p.v * 0.33) * power
  const [, hx, hy, hz] = o.hub
  function release(kind, index, x, y, z, arm, length, phase) {
    const item = wave.bodies[wave.bodyIndex++ % wave.bodies.length]
    const mast = kind === 'mast',
      slip = (r() - 0.5) * 16 * power
    const kick = (mast ? 6 : 13 + r() * 8) * power
    Object.assign(item, {
      o,
      kind,
      index,
      age: 0,
      landed: false,
      life: 3.6,
      x,
      y,
      z,
      x0: x,
      y0: y,
      z0: z,
      nx,
      nz,
      arm,
      length,
      phase,
      angle: 0,
      roll: phase,
      reduced,
      hinge: mast ? 0.28 : 0,
      rate: 2 * power,
      spin: (mast ? 1.4 + index * 0.51 : 2.2 + r() * 2.7) * power,
      vx: nx * kick + dx * (speed + slip),
      vz: nz * kick + dz * (speed + slip),
      vy: (mast ? 4 : 6 + r() * 6) * power,
    })
  }
  if (!previous || blade!=null) {
    const index=blade ?? 0
    const phase = angleAt(o.blades[index], p.world)
    o.lostBlades = (o.lostBlades ?? (previous ? 1 : 0)) | (1<<index)
    const offset = -Math.sin(phase) * o.span * 0.5
    release(
      'blade',
      index,
      hx + offset * Math.cos(o.yaw),
      hy + Math.cos(phase) * o.span * 0.5,
      hz - offset * Math.sin(o.yaw),
      0,
      o.span,
      phase,
    )
  }
  if (previous < 2 && stage >= 2) release('rotor', 1, hx, hy, hz, 0, o.span, angleAt(o.blades[0], p.world))
  if (stage === 3) {
    const length = o.h / 3
    for (let i = 0; i < 3; i++) {
      const arm = (i + 0.5) * length
      release('mast', i, o.x, o.y + arm, o.z, arm, length, 0)
    }
    o.hit = true
    wave.record?.(o)
    strikeSurface(wave, world, o.x, o.z, nx, nz, 1, reduced)
  }
  const { x, y, z } = point ?? (stage === 3 ? { x: o.x, y: o.y + 1.6, z: o.z } : { x: hx, y: hy, z: hz })
  scatter(wave, x, y, z, nx, nz, power, reduced, false)
  if (!reduced) wave.impacts.sparks.burst(x, y, z, dx, dz, speed, stage === 3 ? 1.25 : 0.7, true, false)
  o.damage = stage
  world.dirty = true
}

export function passTurbines(wave, world, tile, p, dx, dz, mach, width, lead, moved, reduced, onBreak) {
  if (mach < 1 || p.age !== 0) return
  for (const o of tile.turbines) {
    if (o.hit || p.y > o.y + o.h + 6 || p.y < o.y - 9) continue
    const X = o.x - p.x,
      Z = o.z - p.z,
      ahead = X * dx + Z * dz,
      side = Z * dx - X * dz
    const gap = Math.abs(side),
      front = (lead + o.span - ahead - 0.48 * gap) / lead
    if (ahead < -moved - 2 || gap > width + o.span * 0.55 || front < 0.08) continue
    const stage =
      mach >= 8 && front > 0.52 && gap <= width + 2 ? 3 : mach >= 3 && front > 0.28 && gap <= width + 6 ? 2 : 1
    if (stage <= o.damage) continue
    const sign = Math.sign(side) || 1,
      nx = -dz * sign,
      nz = dx * sign
    const previous = o.damage
    breakTurbine(wave, world, o, stage, p, nx, nz, dx, dz, reduced)
    if (stage === 3) wave.impacts.hit(o, nx, nz, dx, dz, gap, p.v, reduced)
    // One fast frame can cross several thresholds. Only sound parts still attached.
    if (onBreak) {
      const distance = Math.hypot(gap, Math.max(0, ahead))
      if (!previous) onBreak('blade', distance, side)
      if (previous < 2 && stage >= 2) onBreak('rotor', distance, side)
      if (stage === 3) onBreak('turbine', distance, side)
    }
  }
}

const tilt = new Matrix4(),
  axis = new Vector3()
function rotate(item) {
  return tilt.makeRotationAxis(axis.set(item.nz, 0, -item.nx), item.angle)
}

export function fallTurbine(wave, world, item, p, onBreak) {
  const { age, hinge, arm, rate, nx, nz, kind, length, o } = item
  const t = age - Math.min(age, hinge)
  // Accelerate about the foot until the joints shear. Each section then
  // inherits the tangential velocity of its own centre of mass.
  const a = 0.5 * rate * (hinge ? Math.min(age, hinge) ** 2 / hinge : 0)
  const reach = arm * (Math.sin(a) + t * rate * Math.cos(a))
  item.x = item.x0 + nx * reach + item.vx * t
  item.z = item.z0 + nz * reach + item.vz * t
  item.y = item.y0 + arm * (Math.cos(a) - 1 - t * rate * Math.sin(a)) + t * (item.vy - 19 * t)
  item.angle = a + t * item.spin
  item.roll = item.phase + t * item.spin
  if (!t || item.landed) return
  const { x, y, z } = item
  let low = y,
    px = x,
    pz = z
  if (kind === 'mast') {
    const end = Math.sign(Math.cos(item.angle)) * length * 0.5
    low -= end * Math.cos(item.angle)
    px -= nx * end * Math.sin(item.angle)
    pz -= nz * end * Math.sin(item.angle)
  } else {
    const matrix = rotate(item)
    for (let i=0; i<(kind==='blade'?2:3); i++) {
      if (kind==='rotor' && missing(o,i)) continue
      const angle = item.roll + i * (kind==='blade'?Math.PI:2*Math.PI/3),
        u = -Math.sin(angle)
      const tip = axis
        .set(u * Math.cos(o.yaw), Math.cos(angle), -u * Math.sin(o.yaw))
        .applyMatrix4(matrix)
        .multiplyScalar(kind === 'blade' ? length * 0.5 : length)
      if (y + tip.y < low) {
        low = y + tip.y
        px = x + tip.x
        pz = z + tip.z
      }
    }
  }
  const floor = world.height(px, pz)
  if (low > floor) return
  item.landed = true
  const liquid = strikeSurface(wave, world, px, pz, nx, nz, kind === 'blade' ? 0.48 : 0.8, item.reduced)
  if (onBreak) {
    const dx = px - p.x, dz = pz - p.z
    const side = dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw)
    const weight = kind === 'blade' ? .48 : kind === 'rotor' ? .76 : item.index === 2 ? 1 : .86
    onBreak(liquid ? 'turbineSplash' : 'turbineDrop', Math.hypot(dx, dz, floor - p.y), side, weight)
  }
  item.life = Math.min(item.life, age + 0.28)
}

export function drawTurbinePiece(b, item) {
  const { o, x, y, z, kind, index, length, roll } = item
  b.transform = rotate(item).setPosition(x, y, z)
  if (kind === 'mast') {
    const width = 1.68 * (1.15 - 0.13 * index)
    b.put('flue', 0, 0, 0, width, length, width, o.color)
    if (index === 2) b.put('box', 0, length * 0.5, 0, 1.9, 2, 4, o.head[7], o.yaw)
  } else if (kind === 'blade') {
    const offset = Math.sin(roll) * length * 0.5
    b.put(
      'blade',
      offset * Math.cos(o.yaw),
      -Math.cos(roll) * length * 0.5,
      -offset * Math.sin(o.yaw),
      length,
      length,
      length,
      o.blades[index][7],
      o.yaw,
      0,
      roll,
    )
  } else {
    b.put('stone', 0, 0, 0, 2.2, 2.2, 2.2, o.hub[7])
    for (let i = 0; i < 3; i++)
      if (!missing(o,i)) b.put('blade', 0, 0, 0, length, length, length, o.blades[i][7], o.yaw, 0, roll + (i * 2 * Math.PI) / 3)
  }
  b.transform = null
}
