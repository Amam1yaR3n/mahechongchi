import { Euler, Matrix4 } from 'three'
import { SIZE, random } from './rules.js'
import { speedKmh } from './impact-speed.js'
import { smooth } from './motion.js'
import { feedbackAt } from './surface.js'

const rotation = new Euler(0, 0, 0, 'YXZ'),
  matrix = new Matrix4()

// A small stone keeps its own place in the ground batch. Write the pose
// back to the source part as well, so crossing a tile boundary cannot undo a kick.
export class Pebbles {
  active = new Set()
  impulse(world, o, vx, vz, vy) {
    if (o.sunk || this.active.has(o)) return
    const [, x, y, z] = o.part
    Object.assign(o, { vx, vz, vy, age: 0, rest: y - world.height(x, z) })
    this.active.add(o)
  }
  kick(world, p, moved, reduced) {
    const dx = Math.sin(p.yaw),
      dz = -Math.cos(p.yaw)
    const step = smooth(8, 36, speedKmh(p))
    const gust = smooth(90, 220, p.game)
    const width = 2 + gust * 13 + smooth(220, 360, p.game) * 10
    for (const tile of world.tiles.values()) {
      if (!tile.pebbles || tile.age !== p.age || Math.abs(tile.i - world.i) > 1 || Math.abs(tile.j - world.j) > 1)
        continue
      if (Math.max(Math.abs(tile.x - p.x), Math.abs(tile.z - p.z)) > SIZE / 2 + width + moved + 14) continue
      for (const o of tile.pebbles.values()) {
        if (o.sunk || this.active.has(o)) continue
        const [, x, y, z, w, h] = o.part
        const ahead = (x - p.x) * dx + (z - p.z) * dz,
          side = (z - p.z) * dx - (x - p.x) * dz
        if (ahead < -moved - 0.38 || ahead > 0.38 || p.y > y + h * 0.6 + 0.16 || p.y < y - 1.3) continue
        const direct = Math.abs(side) < 0.32 + w * 0.46
        const force = direct ? .28 + .72 * step : gust * (1 - smooth(1, width, Math.abs(side)))
        if (force < 0.12) continue
        const speed = ((reduced ? 0.32 : 1) * force * (4 + gust * 9)) / (1 + h * 0.73)
        const lateral = (Math.sign(side) || 1) * (direct ? 0.35 : 0.96) * speed,
          forward = (direct ? 0.94 : 0.28) * speed
        this.impulse(world, o, dx * forward - dz * lateral, dz * forward + dx * lateral, speed * .63 * step)
      }
    }
  }
  update(world, p, dt, moved, reduced, rebuilt) {
    if (!dt) return
    if (moved && !p.wall && !p.blocked && p.air <= 1.5) this.kick(world, p, moved, reduced)
    if (!this.active.size) return
    const mesh = world.ground.types.stone
    for (const o of this.active) {
      const a = o.part
      const visible = Math.abs(o.tile.i - world.i) <= 1 && Math.abs(o.tile.j - world.j) <= 1
      if (!visible) {
        a[2] = world.height(a[1], a[3]) + o.rest
        this.active.delete(o)
        continue
      }
      // Substeps also catch a bank between two widely spaced render frames.
      const steps = Math.ceil(dt * 90)
      for (let n = 0; n < steps; n++)
        if (advance(o, world, dt / steps, reduced)) {
          this.active.delete(o)
          break
        }
      rotation.set(a[9] || 0, a[8] || 0, a[10] || 0)
      matrix.makeRotationFromEuler(rotation).scale({ x: a[4], y: a[5], z: a[6] }).setPosition(a[1], a[2], a[3])
      world.ground.updateSlot(mesh, o.slot, matrix, rebuilt)
    }
  }
}

function advance(o, world, dt, reduced) {
  const a = o.part
  const dx = o.vx * dt,
    dz = o.vz * dt
  a[1] += dx
  a[3] += dz
  a[2] += (o.vy - 15 * dt) * dt
  o.vy -= 30 * dt
  o.age += dt
  const [, x, y, z, , h, , , yaw = 0] = a
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const spin = (reduced ? 0.36 : 1) / Math.max(0.24, h * 0.5)
  a[9] = (a[9] || 0) + (dz * c + dx * s) * spin
  a[10] = (a[10] || 0) - (dx * c - dz * s) * spin
  const floor = world.height(x, z) + o.rest
  if (y > floor) return false
  a[2] = floor
  const surface = feedbackAt(world.at(x, z), x, z, world.age)
  if (surface?.liquid) {
    o.sunk = true
    a[2] = -a[4] - 1
    const r = random(x * 83, z * 71)
    for (let i = 0; i < (reduced ? 2 : 7); i++) {
      const d = 0.06 + 0.12 * r()
      const drop = world.pressure.chip(
        x,
        0.05,
        z,
        r() * 4 - 2,
        1 + 4 * r(),
        r() * 4 - 2,
        d,
        d * 1.6,
        d,
        0xaeeaff,
        r,
        0,
        'stone',
      )
      drop.bounce = false
    }
    return true
  }
  if (o.vy < -2 && surface?.bounce) {
    o.vy *= -0.32
    o.vx *= 0.64
    o.vz *= 0.64
  } else {
    o.vy = 0
    const drag = Math.exp(-(surface?.loose ? 15 : 8) * dt)
    o.vx *= drag
    o.vz *= drag
  }
  return o.age > 1.6 || Math.hypot(o.vx, o.vz) < 0.13
}
