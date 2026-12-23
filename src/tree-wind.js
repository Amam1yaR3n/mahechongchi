import * as T from 'three'
import { speedKmh } from './impact-speed.js'
import { smooth } from './motion.js'
import { SIZE, random } from './rules.js'

// Only plants inside the moving pressure front or still springing back have
// state. Store tilt in world axes so a turn cannot swivel the previous wake.
export class TreeWind {
  constructor() {
    this.active = new Map()
  }
  reset() {
    this.active.clear()
  }
  push(world, p, reduced) {
    const power = smooth(66, 209, p.game)
    if (!power || p.wall || p.blocked || p.age >= 5) return
    const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw)
    const width = 15 + 18 * power + 8 * smooth(225, 510, p.game)
    // Keep the leading edge in the chase camera long enough to see it move.
    // The centre opens first; the same front reaches the flanks later.
    const reach = Math.min(68, 4 + .54 * p.v)
    const radius = SIZE * .5 + Math.hypot(reach, width)
    for (const tile of world.tiles.values()) {
      if (Math.abs(tile.x - p.x) > radius || Math.abs(tile.z - p.z) > radius) continue
      for (const tree of tile.vegetation ?? tile.objects) {
        if (tree.type !== 'tree' || tree.hit) continue
        const x = tree.x - p.x, z = tree.z - p.z
        const ahead = x * dx + z * dz, side = z * dx - x * dz
        const distance = Math.abs(side)
        if (distance >= width || ahead < -2 || ahead > reach) continue
        const wave = smooth(0, .47 * reach, reach - ahead - .64 * distance)
        const spread = 1 - smooth(width * .2, width, distance)
        const clearance = Math.max((p.air || 0) - tree.h, 0)
        const coupling = 1 - smooth(0, 15, clearance)
        const drive = power * wave * spread * coupling * smooth(.2, 1.6, distance)
        if (drive <= .002) continue
        const outward = Math.sign(side)
        const ux = (-dz * outward + dx * .18) / 1.016
        const uz = (dx * outward + dz * .18) / 1.016
        // Avoid burying the crown on rising ground or pushing street trees
        // through the adjacent facades. The root stays on its original face.
        const h = tree.h
        const rise = world.height(tree.x + ux * h, tree.z + uz * h) - (tree.y || 0)
        const limit = tile.kind === 'city' ? .59 : 1.24 - Math.max(0, Math.atan2(rise, h))
        const flex = tree.species==='araucaria' ? .37 : tree.species==='raft' ? .48 : 1
        const angle = drive * Math.max(.2, limit) * flex * (reduced ? .23 : 1)
        let state = this.active.get(tree)
        if (!state) {
          state = { x: 0, z: 0, vx: 0, vz: 0 }
          this.active.set(tree, state)
        }
        state.tx = angle * ux
        state.tz = angle * uz
        state.hold = .035 + h * .015 + drive * .092
      }
    }
  }
  bend(o, x, z, force, reduced, direct=false) {
    let state = this.active.get(o)
    if (!state) {
      state = { x: 0, z: 0, vx: 0, vz: 0 }
      this.active.set(o, state)
    }
    const angle = force * (reduced ? 0.26 : 1) * (o.kind === 'shrub' ? 0.48 : 1)
    state.tx = angle * x
    state.tz = angle * z
    state.hold = (direct ? 0.19 : 0.09) + (o.kind === 'reed' ? 0.06 * o.h : 0)
    return state
  }
  brush(world, p, moved, reduced) {
    if (p.wall || p.blocked || p.air > 2) return
    const dx = Math.sin(p.yaw),
      dz = -Math.cos(p.yaw)
    const kmh = speedKmh(p)
    const power = smooth(20, 132, p.game)
    const width = 1.4 + power * 12 + smooth(220, 360, p.game) * 10,
      lead = 0.48 + power * 9
    for (const tile of world.tiles.values()) {
      if (
        !tile.cover ||
        Math.abs(tile.x - p.x) > SIZE * 0.5 + width + lead + moved ||
        Math.abs(tile.z - p.z) > SIZE * 0.5 + width + lead + moved
      )
        continue
      for (const o of tile.cover.values()) {
        const x = o.x - p.x,
          z = o.z - p.z,
          side = z * dx - x * dz,
          ahead = x * dx + z * dz
        const gap = Math.abs(side)
        if (ahead < -moved - 0.52 || ahead > lead || gap > width || p.y > o.y + o.h + 0.8 || p.y < o.y - 1.6)
          continue
        const direct = gap < 0.35 + o.w * 0.5 && ahead < 0.4 && p.y < o.y + o.h + 0.12
        const force = direct ? .38 + .89 * smooth(8, 35, kmh) : power * (1 - smooth(0.48, width, gap)) * (1 - smooth(0, lead, ahead))
        if (force < 0.01) continue
        const push = direct ? 0.92 : 0.23,
          outward = (direct ? 0.39 : 0.97) * (Math.sign(side) || 1)
        const state = this.bend(o, dx * push - dz * outward, dz * push + dx * outward, force, reduced, direct)
        if (o.kind === 'shrub' && direct && kmh >= 30 && !state.shed && !reduced) {
          state.shed = true
          const r = random(o.x * 53, o.z * 103)
          for (let i = 0; i < 4; i++) {
            const lateral = (r() - 0.5) * 6,
              drift = 0.8 + r() * 2.5
            world.pressure.fragment(
              o.x,
              o.y + o.h * 0.58,
              o.z,
              dx * drift - dz * lateral,
              2 + r() * 3,
              dz * drift + dx * lateral,
              0.1 + 0.13 * r(),
              'leaf',
              o.parts[0][7],
              i,
              r,
              o.y,
            )
          }
        }
      }
    }
  }
  update(world, p, dt, moved, reduced, rebuilt) {
    if (dt > 0 && moved > 0) {
      this.push(world, p, reduced)
      this.brush(world, p, moved, reduced)
    }
    if (!this.active.size) return
    for (const [tree, state] of this.active) {
      const tile = tree.tile
      if (tree.hit || Math.abs(tile.i - world.i) > 1 || Math.abs(tile.j - world.j) > 1) {
        this.active.delete(tree)
        continue
      }
      state.hold -= dt
      const driven = state.hold > 0
      // Exact damped spring step for a fixed target. A strong gust takes
      // hold quickly; unloading is slower with one small overshoot.
      const heavy = tree.species === 'araucaria'
      const reed = tree.kind === 'reed'
      const decay = driven ? heavy ? 10 : reed ? 15 : 22 : reed ? 4.6 : 5.8
      const freq = driven ? heavy ? 7 : 13 : reduced ? 2 : reed ? 9 - tree.h : Math.max(3,12 - .43 * tree.h)
      const loss = Math.exp(-decay * dt)
      const c = loss * Math.cos(freq * dt), s = loss * Math.sin(freq * dt) / freq
      const k = decay * decay + freq * freq
      const x = state.x - (driven ? state.tx : 0)
      const z = state.z - (driven ? state.tz : 0)
      state.x += (c + decay * s - 1) * x + s * state.vx
      state.z += (c + decay * s - 1) * z + s * state.vz
      state.vx = (c - decay * s) * state.vx - k * s * x
      state.vz = (c - decay * s) * state.vz - k * s * z
      if (state.hold < -1.45) {
        this.active.delete(tree)
        state.x = state.z = 0
      }
      pose(world.ground, tree, state.x, state.z, rebuilt)
    }
  }
}

const axis = new T.Vector3(), position = new T.Vector3(), scale = new T.Vector3()
const lean = new T.Quaternion(), spin = new T.Quaternion(), angles = new T.Euler()
const matrix = new T.Matrix4()

// Recompose from immutable part offsets, never from the last frame's pose.
// This also covers single-instance firs whose origin is already at the root.
function pose(batch, tree, x, z, rebuilt) {
  const y = tree.y || 0
  const angle = Math.hypot(x, z)
  if (angle) lean.setFromAxisAngle(axis.set(z / angle, 0, -x / angle), angle)
  else lean.identity()
  for (let i = 0; i < tree.parts.length; i++) {
    const [type, cx, cy, cz, w, h, d, , ry = 0, rx = 0, rz = 0] = tree.parts[i]
    if (type === 'dark') continue
    const mesh = batch.types[type], slot = tree.slots[i]
    position.set(cx - tree.x, cy - y, cz - tree.z).applyQuaternion(lean)
    position.x += tree.x
    position.y += y
    position.z += tree.z
    // The base of a frond stays on the crown while the tips fold
    // independently, most strongly on the windward side.
    const fold = type==='frond' || type==='cycad' || type==='quill' || type==='bladeLeaf'
      ? (x*Math.sin(ry)+z*Math.cos(ry))*.5 : 0
    spin.setFromEuler(angles.set(rx+fold, ry, rz, 'YXZ')).premultiply(lean)
    batch.updateSlot(mesh, slot, matrix.compose(position, spin, scale.set(w, h, d)), rebuilt)
  }
}
