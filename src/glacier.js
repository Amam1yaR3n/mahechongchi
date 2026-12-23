import { Box3, Euler, Matrix3, Matrix4, Plane, Triangle, Vector3 } from 'three'
import { clamp, random } from './rules.js'
import { shedIce } from './icicle.js'
import { surfaceFeedback } from './surface.js'
import { corners, crown, cuts, sections, solids } from './glacier-model.js'
export { iceGeometry } from './glacier-model.js'

const types = ['iceBase', 'iceCore', 'iceCap']
// The glacier is concave. Keep each buttress separate, otherwise the
// empty slots between them would block the player like a solid wall.
const faces = solids.map(triangles => triangles.map(([a, b, c]) => new Plane().setFromCoplanarPoints(a, b, c)))
const outline = [...new Set(solids.flat(2))]
const bed = outline.filter(v => v.y < 0)
const lid = cuts[1].clone().normalize()
const sample = new Vector3()

export function glacierField(tile) {
  tile.scenery = []
  tile.peaks = tile.landmarks.map(part => {
    const [, x, y, z, w, height, d, color, yaw, rx, rz] = part
    const frame = new Matrix4()
      .makeRotationFromEuler(new Euler(rx, yaw, rz, 'YXZ'))
      .scale(new Vector3(w, height, d))
      .setPosition(x, y, z)
    const bounds = new Box3()
    for (const v of outline) bounds.expandByPoint(sample.copy(v).applyMatrix4(frame))
    // Most sections are distant. Only allocate world-space seams once
    // pressure or a direct hit reaches the section.
    let points
    return {
      type: 'iceberg',
      tile,
      part,
      x,
      y,
      z,
      w,
      h: bounds.max.y - y,
      color,
      frame,
      bounds,
      get points() {
        return (points ??= [bed, ...sections, crown].map(r => r.map(v => v.clone().applyMatrix4(frame))))
      },
      damage: 0,
      hit: false,
    }
  })
}

export function drawPeak(b, o) {
  if (o.hit) return
  if (!o.damage) {
    b.put(...o.part)
    return
  }
  for (let i = 0; i < (o.damage === 2 ? 2 : 3); i++) b.put(types[i], ...o.part.slice(1))
}

export function peakHit(o, p, dx, dz, radius = .3) {
  const { min, max } = o.bounds
  if (
    o.hit ||
    p.x < min.x - radius - Math.abs(dx) ||
    p.x > max.x + radius + Math.abs(dx) ||
    p.z < min.z - radius - Math.abs(dz) ||
    p.z > max.z + radius + Math.abs(dz) ||
    p.y > o.y + o.h + radius ||
    p.y < min.y - radius
  )
    return null
  if (!o.planes) {
    const normal = new Matrix3().getNormalMatrix(o.frame)
    const transform = f => f.clone().applyMatrix4(o.frame, normal)
    o.planes = faces.map(group => group.map(transform))
    o.lid = transform(lid)
  }
  let first = null
  next: for (const hull of o.planes) {
    let enter = 0,
      exit = first ?? 1
    for (let i = 0; i < hull.length + (o.damage === 2 ? 1 : 0); i++) {
      const f = hull[i] ?? o.lid,
        n = f.normal
      const d = n.x * p.x + n.y * p.y + n.z * p.z + f.constant - radius
      const v = n.x * dx + n.z * dz
      if (v < 0) enter = Math.max(enter, -d / v)
      else if (v > 0) exit = Math.min(exit, -d / v)
      else if (d > 0) continue next
      if (enter > exit) continue next
    }
    first = enter
  }
  return first
}

// A planted foot under a cornice can be inside the bounds of its
// glacier yet metres from the wall. Let the pulse reach the tips first.
export function supportDistance(o,p){
  if(peakHit(o,p,0,0,0)===0)return 0
  const face=new Triangle(),foot=new Vector3(p.x,p.y,p.z)
  let best=Infinity
  for(const solid of solids)for(const [a,b,c] of solid){
    face.a.copy(a).applyMatrix4(o.frame)
    face.b.copy(b).applyMatrix4(o.frame)
    face.c.copy(c).applyMatrix4(o.frame)
    best=Math.min(best,face.closestPointToPoint(foot,sample).distanceToSquared(foot))
  }
  return Math.sqrt(best)
}

const frost = surfaceFeedback('sea', 3)
function spray(wave, o, x, y, z, nx, nz, power, reduced, count) {
  const r = random(x * 137 + y, z * 53)
  wave.impacts.dust.burst(x, y, z, nx, nz, -nz, nx, 12, frost, power, reduced, 'impact')
  for (let i = 0; i < (reduced ? Math.ceil(count * 0.27) : count); i++) {
    const theta = r() * Math.PI * 2,
      side = power * (6 + r() * 16),
      kick = power * (4 + r() * 12)
    const size = 0.13 + r() ** 3 * (count > 18 ? 1.94 : 0.88)
    const chip = wave.chip(
      x,
      y,
      z,
      nx * kick + Math.sin(theta) * side,
      power * (3 + 18 * r()),
      nz * kick + Math.cos(theta) * side,
      size,
      size * (0.3 + r() * 0.52),
      size * 1.45,
      i % 3 ? 0xc2f3ff : o.color,
      r,
      Math.min(o.y, y),
      i % 2 ? 'shard' : 'stone',
    )
    chip.life += 0.36
  }
}

function launch(wave, o, i, nx, nz, dx, dz, power, reduced, r) {
  const vertices = corners[i].map(v => v.clone().applyMatrix4(o.frame))
  const centre = new Vector3()
  for (const v of vertices) centre.add(v)
  centre.multiplyScalar(1 / vertices.length)
  const push = power * (10 + 5 * i + r() * 7),
    drift = power * (4 + r() * 10)
  const body = wave.bodies[wave.bodyIndex++ % wave.bodies.length]
  Object.assign(body, {
    o,
    age: 0,
    life: 3,
    i,
    nx,
    nz,
    centre,
    corners: vertices,
    power,
    reduced,
    vx: nx * push + dx * drift,
    vz: nz * push + dz * drift,
    vy: power * (5 + 3 * i + r() * 4),
    spin: power * (1.1 + i * 0.5 + r()),
    pose: new Matrix4(),
  })
}

export function breakPeak(wave, world, o, stage, p, dx, dz, side, reduced, travel = null, onBreak, listener = p) {
  if (stage <= o.damage) return
  const direct = travel !== null,
    nx = -dz * side,
    nz = dx * side
  const r = random(o.x * 97, o.z * 79)
  const power = (0.79 + 0.42 * clamp(p.v / 95)) * (reduced ? 0.54 : 1)
  if (stage >= 2 && o.icicles) shedIce(wave,o.icicles,nx,nz,reduced,null,listener,onBreak,'support')
  if (stage >= 2 && o.damage < 2) launch(wave, o, 2, nx, nz, dx, dz, power, reduced, r)
  if (stage === 3) {
    launch(wave, o, 1, direct ? -nx : nx, direct ? -nz : nz, dx, dz, power, reduced, r)
    o.hit = true
    wave.record?.(o)
    wave.impacts.cracks.strike(world, p, o.x, o.z, reduced, 0.96)
  } else if (stage === 2) o.h = Math.max(...o.points[2].map(v => v.y)) - o.y
  const edge = o.points[stage === 2 ? 2 : 1].reduce((a, b) => (a.x * nx + a.z * nz < b.x * nx + b.z * nz ? a : b))
  const x = direct ? p.x + dx * travel : edge.x,
    z = direct ? p.z + dz * travel : edge.z
  spray(
    wave,
    o,
    x,
    direct ? p.y + 1 : Math.max(o.y + 0.45, edge.y),
    z,
    nx,
    nz,
    power,
    reduced,
    stage === 3 ? 32 : stage === 2 ? 16 : 9,
  )
  o.damage = stage
  world.dirty = true
}

export function passPeaks(wave, world, tile, p, dx, dz, width, lead, mach, moved, reduced, onBreak) {
  if (mach < 1 || p.age !== 3) return
  for (const o of tile.peaks) {
    if (o.hit || p.y > o.y + o.h + 5 || p.y < o.y - 8) continue
    const x = o.x - p.x,
      z = o.z - p.z,
      ahead = x * dx + z * dz,
      side = z * dx - x * dz
    // Account for the glacier tongue projecting across the running path.
    const { min, max } = o.bounds
    const spanX = (max.x - min.x) * 0.5,
      spanZ = (max.z - min.z) * 0.5
    const across = ((min.z + max.z) * 0.5 - p.z) * dx - ((min.x + max.x) * 0.5 - p.x) * dz
    const gap = Math.max(0, Math.abs(across) - Math.abs(dz) * spanX - Math.abs(dx) * spanZ)
    const front = lead + 8 - ahead - 0.61 * gap
    if (ahead < -moved - Math.abs(dx) * spanX - Math.abs(dz) * spanZ || front <= 0 || gap > width + 5) continue
    const stage = mach >= 10 && front > lead * 0.42 && gap <= width ? 3 : mach >= 3 && front > lead * 0.19 ? 2 : 1
    if (stage <= o.damage) continue
    breakPeak(wave, world, o, stage, p, dx, dz, Math.sign(side) || 1, reduced, null, onBreak)
    onBreak?.(stage === 1 ? 'crack' : stage === 2 ? 'cap' : 'ice', Math.hypot(gap, Math.max(0, ahead)), side)
  }
}

const tmp = new Vector3(),
  axis = new Vector3()
export function fallIce(wave, world, b) {
  const { o, age: t, centre: c, pose, nx, nz } = b
  pose.makeRotationAxis(axis.set(nz, 0, -nx), t * b.spin)
  tmp.copy(c).applyMatrix4(pose)
  pose.setPosition(c.x - tmp.x + b.vx * t, c.y - tmp.y + t * (b.vy - 19 * t), c.z - tmp.z + b.vz * t)
  if (38 * t < b.vy) return
  // A long spike may meet the slope several metres before its centre does.
  for (const v of b.corners) {
    tmp.copy(v).applyMatrix4(pose)
    const { x, z } = tmp,
      y = world.height(x, z)
    if (tmp.y > y) continue
    spray(wave, o, x, y + 0.1, z, nx, nz, b.power, b.reduced, 21)
    wave.impacts.cracks.strike(world, { age: 3, v: 32, yaw: Math.atan2(nx, -nz) }, x, z, b.reduced, 0.52)
    b.o = null
    return { x, y, z }
  }
}
export function drawIce(b, body) {
  b.transform = body.pose
  b.put(types[body.i], ...body.o.part.slice(1))
  b.transform = null
}
