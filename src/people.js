import { CylinderGeometry, Euler, Matrix4 } from 'three'
import { random } from './rules.js'
import { elevation, shoreDistance } from './terrain.js'

// Shared octagonal profiles for tapered clothing and straight cuffs.
function profile(top) {
  const g = new CylinderGeometry(top,.54,1,8,1,false,Math.PI/8).toNonIndexed()
  g.computeVertexNormals()
  return g
}
export const personGeometry = { cloth:profile(.39), band:profile(.54) }

export const outfits = [
  [0x1ca599, 0xf5b624, 0x2684ce, 0xf45738, 0x9853b5, 0xeb7257],
  [0x30465a, 0x764531, 0x385457, 0x413544, 0x995138, 0x28344a],
  [0x217372, 0xbf4931, 0x42578a, 0xd38b37, 0x833951, 0x528577],
  [0x98462a, 0x67392b, 0xb86933, 0x773d25, 0xa05c38, 0x60302a],
]

// Check the entire four-metre walk, including the ends where the group turns.
function clearPath(tile, x, z) {
  const distance = (X, Z) => Math.hypot(X - x, Math.max(0, Math.abs(Z - z) - 2))
  if (tile.objects.some(o => distance(o.x,o.z) < 1.2 + .8 * o.w) ||
      tile.movers.some(o => distance(o.x,o.z) < 8) ||
      tile.landmarks.some(a => distance(a[1],a[3]) < a[4] * .8 + 2)) return false
  // The tongue can reach beyond the nominal width of a rotated section.
  if (tile.peaks?.some(({bounds:{min,max}}) =>
    x >= min.x-1 && x <= max.x+1 && z >= min.z-3 && z <= max.z+3)) return false
  for (let k = -2; k <= 2; k++) {
    if (shoreDistance(tile.grid,x,z+k) > -4) return false
    const y = elevation(tile.land,x,z+k)
    if (Math.abs(y - elevation(tile.land,x,z+k+1)) > .32 ||
        Math.abs(elevation(tile.land,x+.5,z+k) - elevation(tile.land,x-.5,z+k)) > .32) return false
  }
  return true
}

// An independent stream keeps the mammoths, ice peaks and trees in place.
export function iceWalkers(tile) {
  if (tile.kind === 'sea') return
  const r = random(tile.i + 863, tile.j - 292)
  if (r() > .72) return
  const count = r() < .5 ? 2 : 3, dir = r() < .5 ? -1 : 1
  const phase = r() * 2 * Math.PI
  for (let attempt = 0; attempt < 12; attempt++) {
    const side = r() < .5 ? -1 : 1
    const x = tile.x + side * (3.8 + r() * (attempt < 6 ? 5 : 26))
    const z = tile.z + (r() - .5) * 70
    const group = []
    for (let k = 0; k < count; k++) {
      const X = x + side * k * 1.65, Z = z - dir * (k === 1 ? 1.5 : k * .36)
      if (!clearPath(tile,X,Z)) break
      group.push({ type:'person', x:X, y:elevation(tile.land,X,Z), z:Z, origin:Z,
        w:.75, h:1.8, d:.75, hit:false, tile, dir, phase,
        offset:r()*15, variant:k%2, color:outfits[3][k*2 + Math.floor(r()*2)] })
    }
    if (group.length >= 2) {
      tile.movers.push(...group)
      return
    }
  }
}

export function walkPerson(o, t) {
  const phase = t * .48 + (o.phase ?? 0)
  const travel = Math.sin(phase), speed = Math.cos(phase)
  o.z = o.origin + travel * o.dir * 2
  o.y = elevation(o.tile.land, o.x, o.z)
  // Turn in a short arc as the feet slow at each end of the walk.
  o.yaw = Math.atan2(.15 * travel * o.dir, speed * o.dir)
  o.stride = travel * 4 * Math.PI + o.offset
  o.walk = speed
}

// Brace at the hips, keeping planted feet on the walking path. The wake
// remembers the direction at contact even when the runner changes heading.
export function brace(wave,o,nx,nz,mach,distance,width,reduced,stumble=false) {
  if(o.hit || (o.gust && (!stumble || o.gust.stumble)))return
  const force=(.37+.32*Math.min(1,(mach-1)/4))*(1-.58*distance/width)*(reduced?.46:1)
  o.gust={nx,nz,force,start:wave.time,angle:0,stumble,step:0}
  wave.walkers.add(o)
}

export function recover(wave){
  for(const o of wave.walkers){
    const g=o.gust, t=wave.time-g.start
    if(t>=1.3 || o.hit){
      o.gust=null
      wave.walkers.delete(o)
    }else{
      const u=Math.min(1,t/.15)
      g.angle=g.force*u*u*(3-2*u)*Math.exp(-3.3*Math.max(0,t-.15))*Math.cos(Math.max(0,t-.15)*6)
      if(g.stumble) g.step=g.force*1.65*u*u*(3-2*u)*Math.exp(-3*Math.max(0,t-.28))
    }
  }
}

const torso=new Matrix4(),hinge=new Matrix4()
const root = new Matrix4(), angles = new Euler()
const ink = 0x292338, cream = 0xffe7b8, leather = 0x472833
const skins = [0xe4a276, 0xc57e52, 0xf1b085, 0xab6346]

// Local +Z is forward. In flight the same outfit rotates around the hips.
export function drawPerson(batch, o, near, airborne = false) {
  const { y = 0, color, variant, yaw = 0, stride = 0, walk = 0 } = o
  const gust=!airborne && o.gust
  const x=o.x+(gust?.step ? gust.nx*gust.step : 0), z=o.z+(gust?.step ? gust.nz*gust.step : 0)
  const age = airborne ? o.age : o.tile.age, ice = age === 3, robe = age === 2, worker = age === 1 && !variant
  const skin = skins[Math.floor(o.offset) % skins.length]
  const pants = ice ? leather : worker ? color : ink
  const swing = airborne ? .85 : Math.sin(stride) * walk + (gust?.step ? gust.step : 0)
  const bob = airborne ? 0 : .03 * (1 - swing * swing) * Math.abs(walk)
  if (airborne) {
    root.makeRotationFromEuler(angles.set(o.spin, yaw + o.spin, .4, 'YXZ'))
    const m = root.elements
    root.setPosition(o.x - m[4]*.95, o.y - m[5]*.95, o.z - m[6]*.95)
  } else {
    root.makeRotationY(yaw).setPosition(x, y, z)
    if (ice) {
      const h = (dx,dz) => elevation(o.tile.land,x+dx,z+dz)
      batch.put('sandShadow',x,y+.045,z,1.36,1,.86,0x283653,0,
        Math.atan(h(0,-.5)-h(0,.5)),Math.atan(h(.5,0)-h(-.5,0)))
    } else batch.put('dark',x+.66,y+.071,z+.25,1.95,.013,.48,0x34364a,-.4)
  }
  const braceAngle=gust ? Math.max(0,gust.angle) : 0
  if(gust){
    hinge.makeRotationAxis({x:gust.nz,y:0,z:-gust.nx},gust.angle)
    const m=hinge.elements
    hinge.setPosition(x-.84*m[4],y+.84*(1-m[5]),z-.84*m[6])
    torso.multiplyMatrices(hinge,root.makeRotationY(yaw))
    root.setPosition(x,y,z)
  }
  const part = (type,X,Y,Z,w,h,d,c,rx=0,rz=0) => {
    batch.transform=gust && Y>.63 ? torso : root
    batch.put(type,X,Y+bob,Z,w,h,d,c,0,rx,rz)
  }
  const cloth = (...args) => part('cloth',...args)
  const box = (...args) => part('box',...args)
  const band = (...args) => part('band',...args)

  cloth(0,1.09,0,.54,.62,.39,worker ? cream : color,Math.PI)
  cloth(0,1.549,ice ? .115 : .018,.35,.33,.355,skin,Math.PI)
  if (!ice) band(0,1.725,-.006,.383,.105,.431,ink)
  for (const side of [-1,1]) {
    const step = swing * side
    const lift = airborne ? .12 : Math.max(0, Math.cos(stride) * side) * .1 * Math.abs(walk)
    const foot = step * .25
    let ankle = (near ? .1 : 0) + lift - bob
    if (ice && near && !airborne && o.tile.land) {
      const c = Math.cos(yaw), s = Math.sin(yaw)
      ankle += elevation(o.tile.land, x + c*side*.12 + s*foot, z - s*side*.12 + c*foot) - y
    }
    const leg = .84 - ankle
    cloth(side*.12,ankle+leg/2,foot/2,.2,Math.hypot(leg,foot),.23,pants,Math.PI-Math.atan2(foot,leg))
    if (!near) continue
    cloth(side*.12,ankle-.024,foot+.04,.2,.15,.33,age === 0 ? 0xfff6df : leather)
    if (ice) band(side*.12,ankle+.10,foot*.84,.226,.095,.264,0xd6a367)
    const angle = step * (robe ? .22 : .4) - 2.8*braceAngle
    const sleeve = robe ? .26 : ice ? .21 : .17
    cloth(side*.316,1.36-.251*Math.cos(angle),-.25*Math.sin(angle),sleeve,.52,robe ? .34 : .215,
      worker ? cream : color,angle,side*.075)
    cloth(side*.338,1.36-.55*Math.cos(angle),-.55*Math.sin(angle),.146,.195,.17,
      ice ? leather : skin,angle)
  }

  if (age === 0) {
    // A bright short jacket, trainers and either a visor cap or headphones.
    box(0,1.10,-.23,.4,.49,.22,ink)
    if (!variant) {
      cloth(0,1.813,0,.469,.166,.50,color)
      box(0,1.752,.225,.36,.04,.23,ink,-.07)
    } else {
      part('stone',0,1.64,-.214,.31,.43,.32,ink,.36)
      for (const s of [-1,1]) box(s*.2,1.63,0,.085,.185,.168,cream)
      box(0,1.815,0,.433,.055,.103,ink)
      for (const s of [-1,1]) box(s*.194,1.751,0,.042,.136,.098,ink)
    }
    if (near) {
      box(0,1.043,-.35,.31,.208,.055,color)
      box(0,1.09,.169,.031,.59,.037,cream,.089)
      for (const s of [-1,1]) box(s*.146,1.252,.148,.058,.319,.061,ink,.084,s*.13)
    }
  } else if (age === 1) {
    if (worker) {
      cloth(0,1.79,.024,.49,.145,.51,0x684339,.225)
      box(0,1.755,.179,.389,.037,.27,leather)
      cloth(0,.958,0,.51,.39,.42,color)
      box(0,1.1,.177,.327,.261,.054,color)
      if (near) {
        for (const s of [-1,1]) {
          box(.12*s,1.30,.169,.064,.22,.056,color,.08,-s*.12)
          box(.081*s,1.231,-.168,.063,.38,.067,color,-.08,-s*.32)
        }
        band(0,1.423,0,.396,.099,.421,0xbd371f)
      }
    } else {
      cloth(0,1.761,0,.63,.054,.625,ink)
      cloth(0,1.92,0,.436,.291,.45,ink,Math.PI)
      cloth(0,.728,0,.615,.44,.47,color)
      if (near) {
        band(0,1.825,0,.373,.071,.383,0xb3592e)
        part('taper',0,1.249,.19,.26,.32,.071,cream,Math.PI)
        box(0,1.352,.23,.219,.09,.065,0xb83c25)
      }
    }
  } else if (robe) {
    cloth(0,.674,0,.725,.75,.585,color)
    band(0,1.003,0,.578,.105,.46,leather)
    if (variant) {
      cloth(0,1.869,-.053,.20,.17,.214,ink)
      box(0,1.846,-.04,.345,.038,.04,0xe59d44,0,.16)
    } else {
      part('taper',0,1.847,0,.988,.276,.988,0xefad4a,-.085)
      part('taper',0,1.712,.01,.986,.038,.986,0xa45a2a,-.085)
    }
    if (near) {
      box(.019,1.216,.19,.071,.478,.049,cream,.061,-.605)
      box(-.077,1.316,.187,.066,.235,.045,cream,.059,.605)
      box(-.125,.81,.238,.076,.369,.051,0xe4a14a,-.15,-.14)
    }
  } else {
    // A jagged pelt falls over one shoulder, with a pale ruff and fur boots.
    const fur = variant ? 0xdbb078 : 0x673221
    cloth(0,.812,0,.652,.48,.506,color,0,-.128)
    band(0,.949,0,.584,.094,.473,leather,0,-.126)
    part('stone',0,1.336,-.049,.923,.427,.654,fur,0,.128)
    if (variant) {
      part('stone',0,1.62,-.112,.668,.72,.64,fur)
      part('stone',0,1.789,.073,.56,.282,.468,fur)
    } else {
      part('stone',0,1.769,-.019,.567,.372,.588,0x33202a)
      part('stone',0,1.447,.216,.428,.247,.246,0x43232a)
    }
    if (near) {
      for (const s of [-1,1]) {
        part('taper',s*.177,1.596,.127,.125,.339,.211,variant ? fur : 0x33202a,Math.PI)
        part('taper',s*.277,1.196,.045,.225,.34,.307,fur,Math.PI,-s*.13)
      }
      part('taper',-.035,1.194,.247,.112,.235,.126,cream,Math.PI+.19,.2)
      part('taper',.157,.653,.137,.217,.368,.118,color,Math.PI,.2)
    }
  }
  batch.transform = null
}
