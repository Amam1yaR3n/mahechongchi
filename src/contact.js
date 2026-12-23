import { stopMotor } from './motorcar.js'
import { carSpeed as sedanSpeed, motorSpeed, speedKmh } from './impact-speed.js'
import { snapCactus, splitMesa } from './desert.js'
import { wildlife, startle, launchAnimal } from './wildlife.js'
import { feedbackAt } from './surface.js'
import { clamp, random } from './rules.js'
import { breakTimber } from './timber.js'
import { breakFactory } from './factory.js'
import { breakShip } from './ship.js'
import { breakTurbine } from './turbine.js'
import { fellPlant } from './primeval.js'

// Only direct contacts use the swept face. The passing pressure front has
// separate thresholds and can already have stripped the windows from a wall.
export function contact(world, o, p, dx, dz, axis, travel, broken, reduced, detail = false, onSound) {
  if (o.type==='coach'||o.type==='oxCart') return true
  if (wildlife(o)) {
    if (broken) {
      // Paws, muzzles and horns colour the same impact without another launch.
      const accent=detail?.accent
      const hear=accent && onSound
        ? (kind,d,side,w)=>onSound(kind,d,side,w,accent,o) : onSound
      launchAnimal(world.pressure,world,o,p,dx,dz,true,reduced,undefined,hear)
    }
    else if (o.type!=='beast') startle(world.pressure,o,Math.sign((o.z-p.z)*dx-(o.x-p.x)*dz)||1,reduced,.4)
    return true
  }
  if (o.type === 'mesa' && broken) {
    const side = Math.sign((o.z-p.z)*dx-(o.x-p.x)*dz) || 1
    splitMesa(world,o,p,dx,dz,side,reduced,true,true)
    return true
  }
  if (o.type === 'cactus' && broken) {
    const side = Math.sign((o.z-p.z)*dx-(o.x-p.x)*dz) || 1
    snapCactus(world,o,p,dx,dz,side,reduced,true)
    return true
  }
  if (o.halves && broken) {
    // Keep the two halves moving apart even on a broadside strike.
    const side = dx < 0 ? -1 : 1
    breakShip(world.pressure, world, o, 3, p, -dz*side, dx*side, dx, dz, reduced,
      {x:p.x+dx*travel, y:p.y+1, z:p.z+dz*travel})
    return true
  }
  if (o.type === 'turbine' && broken) {
    const side = Math.sign((o.z-p.z)*dx-(o.x-p.x)*dz) || 1
    breakTurbine(world.pressure,world,o,3,p,-dz*side,dx*side,dx,dz,reduced,
      {x:p.x+dx*travel,y:p.y+1,z:p.z+dz*travel})
    return true
  }
  const car = o.type === 'car', metal = car || o.type === 'pole' || o.type === 'turbine'
  const timber = o.type === 'tower' && (o.tile?.age ?? p.age) === 2
  const wood = o.type === 'tree' || o.type === 'cactus' || timber
  const tower = o.type === 'tower', large = tower || o.type === 'mesa'
  if (!metal && !wood && !large && o.type !== 'rock') return false
  const glass = tower && p.age !== 2 && !o.damage
  const nx = axis === 'x' ? Math.sign(dx) : 0
  const nz = axis === 'z' ? Math.sign(dz) : 0
  const x = detail ? p.x + dx*travel : o.x + (nx ? -nx * o.w * .5 : clamp(p.x + dx * travel - o.x, -o.w * .5, o.w * .5))
  const z = detail ? p.z + dz*travel : o.z + (nz ? -nz * o.d * .5 : clamp(p.z + dz * travel - o.z, -o.d * .5, o.d * .5))
  const floor = o.y || 0
  const y = detail ? (detail.y ?? p.y) : clamp(p.y + (car ? .75 : 1.04), floor + .1, floor + o.h)
  // Spread a blocked hit along the intact face. Using the runner's
  // heading here would send half the debris inside a wall on a grazing hit.
  if (!broken) {
    dx = nx
    dz = nz
  }
  const carSpeed = o.motor ? motorSpeed : sedanSpeed
  const kmh = car ? (detail?.kmh ?? speedKmh(p)) : 0
  if (car && !broken) {
    const nudge = kmh >= carSpeed.nudge
    const scale = reduced ? .4 : 1
    o.recoil = { start: world.pressure.time, dx, dz, distance: nudge ? .52*scale : 0,
      tilt: (nx || Math.sign(o.x-p.x) || 1) * (nudge ? .24 : .064) * scale }
    world.pressure.rocking.add(o)
  }
  const slide = car && broken && kmh < carSpeed.tip
  const speed = broken ? p.v : 0
  const force = broken ? (.82 + .32 * clamp(p.v / 55)) * (large ? 1.2 : 1) : .34 + .17 * clamp(p.v / 20)
  const { pressure } = world, { dust, sparks } = pressure.impacts
  const r = random(x * 93, z * 71)
  if (broken && (metal || o.type === 'tree')) {
    const side = Math.sign((o.z - p.z) * dx - (o.x - p.x) * dz) || 1
    const carry = speed * (car ? .81 : .68)
    const lean = world.treeWind.active.get(o)
    if (car && kmh < carSpeed.launch) {
      const distance = (slide ? 3.6 : 4.7) * (reduced ? .83 : 1)
      o.hit = true
      const roll = Math.sign(dx || -dz*side)
      o.skid = { start: pressure.time, roll, tip: !slide && !reduced,
        x: -dz*side*distance + dx*1.8, z: dx*side*distance + dz*1.8 }
      if (o.motor) stopMotor(o)
      if (o.skid.tip && !o.tipped) pressure.tipping.add(o)
    } else if (car) {
      const body = pressure.detach(o, -dz*side, dx*side, dx, dz, carry, lean, reduced)
      const heavy = kmh >= carSpeed.throw
      const power = heavy ? 1 + .4*clamp((kmh-carSpeed.throw)/600)
        : .55 + .35*(kmh-carSpeed.launch)/(carSpeed.throw-carSpeed.launch)
      body.vy *= power * (reduced ? .58 : 1)
      body.spin *= .55 + .6*power
      body.life = 2*body.vy/30 + .18
      body.vx = dx*carry - dz*side*11*power*(reduced ? .55 : 1)
      body.vz = dz*carry + dx*side*11*power*(reduced ? .55 : 1)
    } else if (o.species) fellPlant(pressure,o,-dz*side,dx*side,dx,dz,speed,lean,reduced)
    else pressure.detach(o, -dz * side, dx * side, dx, dz, carry, lean, reduced)
  }
  if (!reduced && (metal || large) && !timber)
    sparks.burst(x - nx * .12, y, z - nz * .12, dx, dz, speed, force, metal, broken && glass)

  if (broken) {
    for (const side of [-1, 1]) {
      const lateral = side * (large ? 1.25 : .58)
      const sx = x - dz * lateral, sz = z + dx * lateral
      const ground = feedbackAt(world.at?.(sx, sz) ?? o.tile, sx, sz, p.age)
      dust.burst(sx, Math.max(floor, y - 1), sz,
        -dz * side, dx * side, dx, dz, speed, ground, force * (large ? .92 : .53), reduced, 'contact')
    }
    if (o.species || slide) return true
    if (timber || (tower && (o.tile?.age ?? p.age) === 1)) {
      const destroy = timber ? breakTimber : breakFactory
      destroy(pressure,o,3,-dz,dx,dx,dz,speed,reduced,{x,y,z})
      world.dirty = true
      return true
    }
  }

  // Thin, fast chips lead the heavier pieces. Bias the latter towards the
  // outsides of the opening and leave the runner's line of sight clear.
  const count = broken ? large ? 74 : wood ? 38 : 26 : 10
  const pieces = reduced ? Math.ceil(count / 5) : count
  for (let i = 0; i < pieces; i++) {
    const side = r() < .5 ? -1 : 1
    const leaf = broken && wood && i % 3 === 0
    const pane = broken && (glass || car) && i % 3 !== 0
    const slab = broken && large && i % 6 < 2 && !pane
    const size = force * (.07 + r() ** 2 * (slab ? .81 : pane ? .36 : .23))
    const span = side * (slab ? .95 + 2.6 * r() : r() * (large && broken ? 1.9 : .41))
    const height = leaf ? floor + o.h * (.42 + .44 * r())
      : slab ? y + 4.7 * r() : y + (r() - .34) * (large && broken ? 2.6 : .94)
    const kick = side * (5 + (pane ? 21 : 13) * r()) * force
    const carry = broken ? speed * (.43 + r() * .61) : 0
    const back = broken ? 0 : .16
    const rebound = broken ? 0 : 2 + r() * 3
    const material = leaf ? 'leaf' : wood ? 'wood' : pane ? 'glass'
      : metal || (tower && slab) ? 'panel' : 'stone'
    const color = leaf || wood || pane ? o.color
      : r() < .5 ? o.color : metal ? 0x343443 : tower ? 0xb09d90 : 0xc78253
    pressure.fragment(x - dz * span - nx * back, height, z + dx * span - nz * back,
      dx * carry - dz * kick - nx * rebound, (r() * 16 - 4) * force, dz * carry + dx * kick - nz * rebound,
      size, material, color, i, r, floor)
  }
  return true
}
