import { clamp, mix, sweep, pace, LIGHT, SPACE, MAX_SPEED } from './rules.js'
import { factoryHit } from './factory.js'

// Pick once at take-off. The speedometer can cross another threshold before
// the same stride finishes, especially in the accelerated preview.
const SONIC = pace(120).v, HEAVY_RESTART = pace(360).v, LIGHT_SPEED = pace(LIGHT).v
const restarts = [
  { speed: 0 },
  { speed: pace(26).v, sparks: true },                       // 100 km/h
  { speed: SONIC, sparks: true, gust: .55 },                 // Mach 1
  { speed: pace(240).v, sparks: true, gust: 1, pull: .21 },  // Mach 10
  { speed: HEAVY_RESTART, heavy: true, radius: 88 },         // Mach 100
  { speed: pace(510).v, heavy: true, radius: 112, dense: true }, // 1% of light speed
  { speed: LIGHT_SPEED, heavy: true, radius: 136, dense: true, echo: true },
]

// The transfer from the runner's ribbons to the meteor uses one travel axis.
export function travelDirection(out, p) {
  const pitch = p.age === 7 ? p.pitch ?? 0 : 0
  const level = Math.cos(pitch)
  return out.set(Math.sin(p.yaw)*level, Math.sin(pitch), -Math.cos(p.yaw)*level)
}

export function smooth(lo, hi, x) {
  const u = clamp((x - lo) / (hi - lo))
  return u * u * (3 - 2 * u)
}
const damp = (v, goal, rate, dt) => mix(v, goal, 1 - Math.exp(-rate * dt))

// On a steep downhill even tiny ripples can end with high vertical speed.
// Only let a genuine separation from the ground produce a hard landing.
export function landingForce(speed, clearance) {
  return clamp((speed - 5) / 66) * smooth(.06, .55, clearance)
}

// Growth seconds choose the shot. Real seconds govern camera inertia and impulses.
export class Motion {
  constructor() {
    this.reset()
  }
  reset() {
    this.time = this.distance = this.drive = this.rest = this.tight = this.turn = this.rise = 0
    this.event = this.pre = this.kick = this.impact = 0
    this.charge = this.release = this.sonic = this.reverse = 0
    this.surge = this.flowDistance = this.slipstream = 0
    this.target = 120
    this.eventAge = this.arrivalAge = 10
    this.epoch = null
    this.clearance = this.landing = this.quake = this.freshwater = 0
    this.landingAge = 1
    this.stopTime = this.launchPower = this.launch = this.launchFoot = 0
    this.launchGrounded = false
    this.restart = null
    this.scuff = 0
    this.launchAge = 1
    this.transit = this.transitTime = this.approach = this.warp = this.tunnel = 0
    this.yaw = this.drift = this.wide = this.energy = this.cool = this.strength = this.trail = 0
    this.spaceTime = this.chase = this.flight = this.fusion = 0
    this.range = 5.2
    this.pullback = 1
    this.height = 2.02
    this.pitch = -.106
    this.fov = 54
    this.roll = 0
  }
  trigger(event) {
    // A milestone takes over the screen, even if it follows a quick restart.
    this.launchPower = this.launch = this.scuff = 0
    this.restart = null
    this.event = event
    this.eventAge = 0
  }
  hit(big) {
    this.impact = Math.max(this.impact, big ? 1 : .32)
  }
  // Trigger on the first successful stride. A short lift between taps
  // won't recharge a second impulse while the first is still on screen.
  pushOff(speed, reduced, foot = 1, grounded = false) {
    if (this.stopTime < .095 || this.launchAge < .56 || this.eventAge < .32) return 0
    const load = smooth(.06, .22, this.stopTime)
    // Converting an era's fractional journey time can round one ulp low.
    const profile = restarts.findLast(row => speed >= row.speed * (1 - Number.EPSILON))
    const heavy = profile.heavy
    const scuff = grounded && !heavy ? smooth(4, HEAVY_RESTART, speed) * load : 0
    // Keep the existing high-speed hit, including its strength at the cut.
    const power = heavy ? (.5 + .35 * smooth(SONIC, LIGHT_SPEED, speed) +
      .15 * smooth(LIGHT_SPEED, MAX_SPEED, speed)) * load : 0
    if (power < .05 && scuff < .012) return 0
    this.launchAge = 0
    this.restart = profile
    this.scuff = scuff
    this.launchPower = reduced ? 0 : power
    this.launchFoot = foot
    this.launchGrounded = grounded
    return power
  }
  get gust() {
    if (!this.restart?.gust || !this.scuff) return 0
    return Math.sqrt(this.scuff) * (1 - smooth(.09, .25, this.launchAge))
  }
  // Keep the pressure wave tied to the planted stride even across a shoreline.
  get boom() {
    if (!this.launchGrounded || !this.launchPower || this.launchAge >= .32) return 0
    return smooth(.06, .5, this.launchPower) * (.7 + .4 * this.launchPower) *
      (1 - smooth(.14, .32, this.launchAge))
  }
  land(force) {
    if (force <= .02 || (this.landingAge < .16 && force <= this.landing)) return false
    this.landing = force
    this.landingAge = 0
    return true
  }
  updateFlight(p, dt, reduced) {
    this.clearance = p.air || 0
    const age = this.landingAge = Math.min(1, this.landingAge + dt)
    this.quake = reduced || age >= .32 ? 0 :
      -this.landing * Math.exp(-age * 12) * Math.sin(age * 54)
  }
  update(p, dt, moved, growthRate, reduced, aspect, yaw, obstruction, surface) {
    if (!dt) return
    this.updateFlight(p, dt, reduced)
    this.time += dt
    this.distance += moved
    this.eventAge += dt
    this.stopTime = p.running || !this.distance ? 0 : this.stopTime + dt
    this.launchAge += dt
    if (this.epoch !== p.age || reduced || this.launchAge >= .44) {
      this.launchPower = this.scuff = 0
      this.restart = null
    }
    if (this.launchAge >= .25) this.scuff = 0
    this.launch = this.launchPower * (1 - smooth(.095, .44, this.launchAge))
    // Carry the fraction of the frame past the boundary. Starting at zero
    // unconditionally can repeat the brightest frame and stall the spiral.
    const changed = this.epoch != null && this.epoch !== p.age
    const overshoot = this.transitTime < 0 ? Math.max(0, dt + this.transitTime) : 0
    this.arrivalAge = changed ? overshoot : this.arrivalAge + dt
    this.epoch = p.age
    this.impact *= Math.exp(-dt * 12)
    const moving = moved > 0 && !p.blocked
    this.drive = damp(this.drive, +moving, moving ? 12 : 16, dt)
    this.turn = damp(this.turn, p.turn, 15, dt)
    this.yaw = damp(this.yaw, yaw, 12, dt)
    this.rise = damp(this.rise, +!!p.wall, 11, dt)
    const narrow = 1 - smooth(.56, 1.18, aspect)
    const turn = smooth(.28, .98, Math.abs(this.turn))
    const tight = Math.max(obstruction, .82 * turn, this.rise)
    this.tight = damp(this.tight, tight, tight > this.tight ? 11 : 5, dt)
    const sprint = smooth(0, 75, p.game)
    const space = smooth(SPACE - 4, SPACE, p.game)
    const cruise = smooth(120, 360, p.game)
    // Growth seconds on the HUD curve: break through walls, throw cars,
    // strip facades, then bring down whole blocks. Timber and factories
    // give way around Mach 3 and 22, well before modern towers at Mach 100.
    const breach = smooth(35, 75, p.game)
    const collapse = p.age === 2 ? 180 : p.age === 1 ? 280 : 360
    const damage = .16 * (breach + smooth(61, 135, p.game) +
      smooth(120, 240, p.game) + smooth(120, collapse, p.game))
    const convergence = smooth(120, SPACE * .90, p.game)
    const widening = damage + .36 * convergence
    const late = smooth(LIGHT, SPACE * .94, p.game)
    // Bring the standing runner back into view without changing the stored speed.
    this.rest = damp(this.rest, p.running || reduced ? 0 : late, 5, dt)
    const tightness = Math.max(this.tight, smooth(0, 1, this.rest))
    const framing = reduced ? .10 * smooth(78, 160, p.game) + .90 * convergence : widening
    const wide = framing * (1 - .78 * tightness)
    const factor = reduced ? 0 : 1
    this.wide = wide
    const next = p.game < 120 ? 120 : p.game < 360 ? 360 : p.game < LIGHT ? LIGHT : SPACE
    const lead = next === 120 ? .40 : next === 360 ? .32 : .55
    // With a journey clock the space transition follows the hold. Direct
    // speed previews still approach it as a speed threshold.
    const remaining = next === SPACE && p.untilSwap != null
      ? p.untilSwap : (next - p.game) / (growthRate * (p.multiplier ?? 1))
    const pre = (next !== SPACE || p.age === 6) && moving ? 1 - smooth(0, lead, remaining) : 0
    this.charge = reduced ? 0 : damp(this.charge, pre, 32, dt)
    const age = this.eventAge
    const duration = this.event === 120 ? .7 : this.event === 360 ? .85 : 1
    this.release = reduced ? 0 : 1 - smooth(.095, duration, age)
    this.target = this.release > 0 ? this.event : next
    // Direct starts at high speed inherit the settled look without a burst.
    const settle = reduced ? 1 : smooth(0, .32, age)
    this.sonic = p.game < 120 ? 0 : this.event === 120 ? settle : 1
    const hyper = p.game < 360 ? 0 : this.event === 360 ? settle : 1
    this.reverse = p.game < LIGHT ? 0 : this.event === LIGHT ? settle : 1
    // The incoming half keeps playing after release. Before the cut, freeze
    // the phase with the hold clock and let the lens relax when we stop.
    const leaving = p.game >= LIGHT && p.age < 7
    const entering = 1 - smooth(.065, .65, this.arrivalAge)
    const approach = leaving ? (1 - smooth(.065, .8, remaining)) * this.drive : 0
    const transit = Math.max(entering, approach)
    // Make room for the swirl on both sides of the cut, even with reduced motion.
    const hush = next === 120 && moving ? 1 - smooth(0, .22, remaining) : next === 360 ? 0 : pre
    this.pre = damp(this.pre, Math.max(hush, .86 * transit), 32, dt)
    this.transit = reduced ? 0 : transit
    this.transitTime = approach > 0 ? -remaining : this.arrivalAge
    this.kick = smooth(0, .095, age) * (1 - smooth(.095, this.event === 120 ? .44 : .7, age))
    const pull = this.launch + (this.restart?.pull ?? 0) * this.gust
    const recoil = pull * smooth(0, .065, this.launchAge) * (1 - .72 * this.tight)
    // The runner breaks away before the chase camera catches up. Let
    // the surroundings keep rushing past after the recoil has settled.
    const clear = factor * (1 - .72 * this.tight) * (1 - this.rise)
    const burst = this.kick * clear * (this.event === SPACE ? .36 : 1)
    const boost = this.kick - .72 * this.charge + 1.55 * recoil + .55 * burst
    const run = this.drive
    const flow = clear * run
    const ramp = this.event === SPACE ? .19 : 0
    this.surge = flow * smooth(ramp, ramp + .105, age) *
      (1 - smooth(.32 + ramp, 1.48 + ramp, age)) * (1 - this.launch)
    // Integrate extra flow only over distance actually travelled. A stop
    // must not wind the ribbons backwards as the impulse decays.
    this.flowDistance += moved * (1 + .82 * this.surge + .14 * this.sonic + .16 * hyper)
    this.slipstream = flow * (.21 * this.sonic + .095 * hyper + .075 * this.reverse) *
      (1 - this.charge) * (1 - this.launch) * (1 - this.transit)
    const open = wide * (reduced ? .42 : 1)
    const close = sprint * (1 - open)
    // After the initial wide shot, continue moving the camera back as
    // speed rises, independently of the brief pulses at each breakthrough.
    const dive = late * factor * open
    const speed = p.v ?? moved / dt
    const retreat = clamp((speed - 79) / (MAX_SPEED - 79)) * open
    const boom = 5.2 - .78 * close + (3.55 - 1.6 * narrow) * open +
      factor * .48 * boost
    this.range = boom + (26 - boom) * retreat ** 1.25
    // Allow at least eight running seconds for the shot in accelerated
    // previews. Stopping brings the camera back without losing progress.
    if (p.age !== 7) {
      this.spaceTime = this.chase = 0
    } else {
      if (moving) this.spaceTime += dt
      this.chase = clamp(this.chase + dt * (moving ? .84 : -1.25))
    }
    const flightTime = p.age === 7 ? Math.min(p.game - SPACE, 2 * this.spaceTime) : 0
    const tracking = smooth(0, 1, this.chase)
    const flight = this.flight = smooth(1, 16, flightTime) * tracking
    this.fusion = smooth(1.6, 5.9, Math.min(flightTime, 1.5*this.spaceTime)) * smooth(.02,.8,tracking)
    this.range += (reduced ? 86 : 260) * flight * flight
    this.pullback = reduced ? 1 : this.range / boom
    // Lift the view over the bow wave so bends and islands remain visible.
    const inland = surface === 'river' || surface === 'lake'
    this.freshwater = damp(this.freshwater, +(inland && p.age < 3), 4, dt)
    this.height = 2.02 + 1.12 * this.freshwater - .17 * close + .70 * open - .17 * dive + .20 * turn - .19 * burst
    this.fov = 54 + (reduced ? 8 : 12) * close + (reduced ? 18 : 34 + late * 12) * open +
      Math.max(0, .83 - aspect) * 20 * (1 - open) + factor * 6 * boost
    // Carry a little of the wide shot into the new landscape. Ease the
    // runner down from the old vanishing point as the chase view returns.
    const arrival = p.age < 7 && !reduced ? entering : 0
    this.fov += 24 * arrival
    const offset = .105 - .009 * sprint - .024 * open - .013 * dive - .046 * retreat - .07 * arrival
    // Narrow the lens as the runner merges into the trail.
    const bank = tracking * smooth(2, reduced ? 16 : 7, flightTime)
    this.fov -= factor * 16 * bank * smooth(3,6,flightTime)
    const halfView = Math.tan(this.fov * Math.PI / 360)
    this.pitch = Math.atan(2 * offset * halfView) -
      Math.atan2(this.height - .9, this.range) - .036 * turn
    this.roll = factor * this.turn * .044
    if (this.release && age < .32 && this.event !== SPACE) {
      const t = age - Math.max(0, dt - 1/30)
      const jolt = clear * Math.exp(-10*t) * (1 - smooth(.21,.32,t))
      this.pitch += .104 * halfView * jolt * Math.sin(54*t)
    }
    // The planted foot drives the lens down, then back up on the bass hit.
    // Scale pitch with the field of view to keep the jolt visible at speed.
    if (this.launch && this.launchFoot && this.launchAge < .30) {
      // Sample long frames early enough to catch the initial downstroke.
      const t = this.launchAge - Math.max(0, dt - 1 / 30)
      const jolt = this.launch * (1 - .65 * this.tight) * Math.exp(-10 * t) * (1 - smooth(.20, .30, t))
      this.pitch -= .15 * Math.min(1, halfView) * jolt * Math.sin(55 * t)
      this.roll += .033 * this.launchFoot * jolt * Math.sin(74 * t)
    }
    this.drift = factor * open * (.49 - .30 * narrow) * Math.sin(.96 * this.time) * run
    this.energy = .36 * cruise + .64 * hyper
    this.approach = smooth(510, 655, p.game) * (1 - smooth(LIGHT, LIGHT + 8, p.game))
    // Terrain can lift the camera, but crossing a shore must not change the speed grade.
    this.cool = (.46 * cruise + .54 * hyper) * (1 - .09 * this.reverse)
    const flare = factor * (.22 * breach * (1 - this.sonic) + .32 * this.impact)
    this.trail = smooth(26, 61, p.game) * run * (1 - this.rise) * (1 - .82 * this.charge) *
      (.48 + flare + .52 * this.sonic + .38 * this.release + .85 * this.launch + .56 * this.surge) * (reduced ? .45 : 1)
    this.strength = clamp((.23 * sprint + .14 * this.sonic + .53 * widening + .10 * late + .06 * space) *
      run * (1 - .62 * this.tight) * (1 - this.rise) * (1 - .63 * this.charge) +
      .26 * this.kick + .39 * recoil, 0, 1.19)
    if (reduced) this.strength *= .12
    this.warp = flow * smooth(90, 150, p.game) * (.44 * widening + .56 * late) * (1 - .55 * this.charge)
    this.warp += (1 - this.warp) * .52 * this.surge
    // Only the final third of the run blends the runner into the streaks.
    this.tunnel = smooth(MAX_SPEED * .64, MAX_SPEED * .92, speed) * flow * (1 - .21 * this.transit)
    this.drift *= 1 - retreat
  }
}

// Find solid faces along the camera boom, including faces across a tile boundary.
export function obstruction(world, p, yaw) {
  if (p.age === 7 || p.wall) return 0
  let closest = 1
  const dx = -Math.sin(yaw) * 11, dz = Math.cos(yaw) * 11
  for (const tile of world.tiles.values()) {
    if (Math.abs(p.x - tile.x) > 62 || Math.abs(p.z - tile.z) > 62) continue
    for (const o of tile.objects) {
      if (o.hit || (o.y || 0) + o.h < p.y + .8 || (o.type !== 'tower' && o.type !== 'mesa')) continue
      const hit = p.age===1 && o.type==='tower' ? factoryHit(o,p,dx,dz,.55) : sweep(p.x, p.z, dx, dz, o, .55)
      if (hit) closest = Math.min(closest, hit.t)
    }
  }
  return 1 - smooth(.45, 1, closest)
}
