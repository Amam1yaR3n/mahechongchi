import { seedGranary } from './granary.js'
import { drawGranary, drawGranaryEffects } from './granary-model.js'
import { seedLantern } from './stone-lantern.js'
import { drawLantern, drawLanternEffects } from './lantern-model.js'
import { seedPaifang } from './paifang.js'
import { drawPaifang, drawPaifangEffects } from './paifang-model.js'
import { seedStall } from './market-stall.js'
import { drawStall, drawStallEffects } from './market-model.js'
import { seedCoalPile } from './coal-pile.js'
import { drawCoalPile, drawPileEffects } from './coal-pile-model.js'
import { seedBarrel } from './barrel.js'
import { drawBarrel } from './barrel-model.js'
import { seedBoiler } from './boiler.js'
import { drawBoiler, drawBoilerEffects } from './boiler-model.js'
import { seedWaterTower } from './water-tower.js'
import { drawWaterTower, drawTowerEffects } from './tower-model.js'
import { seedWagon, driveWagon } from './coal-wagon.js'
import { drawWagon } from './wagon-model.js'
import { seedMotor, driveMotor, motorBounds } from './motorcar.js'
import { drawMotor } from './motor-model.js'
import { seedCoach, driveCoach, coachLifetime } from './horse-coach.js'
import { seedHorse } from './courser.js'
import { seedOxCart, driveOxCart } from './ox-cart.js'
import { drawOxCart } from './ox-cart-model.js'
import { drawCoach } from './coach-model.js'
import { Traffic, street } from './traffic.js'
import { horizon, canopyRange, detailRange, moverRange, inReach } from './visibility.js'
import { skidDuration } from './impact-speed.js'
import { populateGiants } from './giants/index.js'
import { drawGiant } from './giants/motion.js'
import { drawPosts } from './tower-remains.js'
import { seedFloe, drawFloe, floeHeight } from './ice-floe.js'
import { seedIcicles } from './icicle.js'
import { glacierField, drawPeak, peakHit } from './glacier.js'
import { SIZE, INTRO_RADIUS, tileAt, random, key, biome, clamp, hash } from './rules.js'
import { elevation, makeTerrain, makeSea, shoreDistance } from './terrain.js'
import { chimney, landmarks, pagoda } from './landmarks.js'
import { makeTurbine, drawTurbine, drawRotor } from './turbine.js'
import { drawShip, fitBoat } from './ship.js'
import { woodland } from './woodland.js'
import { seedCamp, drawCamp, drawFire } from './ice-camp.js'
import { seedBear } from './cave-bear.js'
import { seedDeer } from './giant-deer.js'
import { seedRhino } from './woolly-rhino.js'
import { seedSaber } from './saber-cat.js'
import { placeAnimals, roam, wildlife } from './wildlife.js'
import { populateLake } from './sea-reptile.js'
import { makeFlock, drawFlyer } from './pterosaur.js'
import { drawPerson, iceWalkers, outfits, walkPerson } from './people.js'
import { drawAnimal } from './animal-model.js'
import { primeval } from './primeval.js'
import { seedSmoker, drawSpouts } from './hydrothermal.js'
import { seedArch, drawArchShadow } from './lava-arch.js'
import { seedDome, drawDome } from './lava-dome.js'
import { seedPumice, drawPumice } from './pumice.js'
import { seedSulfur } from './sulfur.js'
import { seedBombs, drawBomb } from './lava-bomb.js'
import { volcanicField, drawVent } from './volcanic.js'
import { seedCrater } from './crater-rim.js'
import { seedCluster, drawCrystalShadow } from './crystal-cluster.js'
import { seedBubble, drawBubble } from './magma-bubble.js'
import { seedPlate, plateHeight } from './lava-plate.js'
import { seedFountain, drawFountain } from './lava-fountain.js'
import { seedIron } from './meteoric-iron.js'
import { basaltField, drawColumn } from './basalt.js'
import { desert } from './desert.js'
import { Landscape, bakeSurface } from './landscape.js'
import { Batches } from './graphics.js'
import { Pebbles } from './pebbles.js'
import { TreeWind } from './tree-wind.js'
import { hasLiquidWater } from './surface.js'
import { PressureWave, drawDamage, drawShell } from './pressure.js'

const paint = [0x5593b7, 0xc87561, 0x414968, 0xe2ad83, 0x8594a9, 0x647597, 0x627ba5, 0x9183a0, 0xb75f50]
const autos = [0xff493a, 0xfbb103, 0xefe4d8, 0x2580c8, 0x464563, 0x42a690]
const leaves = [0x52793e, 0xe3a136, 0x37805b, 0x588b48, 0xd85530, 0x80a443]
export const landName = {
  city: '现代都市',
  forest: '林地',
  ridge: '山地',
  sea: '远洋',
  river: '河流',
  lake: '湖泊',
  plain: '旷野',
  beach: '海岸',
  desert: '沙漠',
}
export function generate(i, j, age, old) {
  const x = i * SIZE,
    z = j * SIZE,
    r = random(i, j),
    pick = (a) => a[Math.floor(r() * a.length)]
  let kind = biome(i, j)
  if (age >= 3 && kind === 'city') kind = age === 4 ? 'forest' : 'plain'
  if (kind === 'desert' && age === 4) kind = 'forest'
  if (kind === 'desert' && age === 5) kind = 'plain'
  if (age >= 6 && kind === 'sea') kind = 'plain'
  const land = old ? (old.crater ? old.originalLand : old.land) : makeTerrain(i, j)
  const grid = kind === 'sea' ? (old?.kind === 'sea' ? old.grid : makeSea(i, j)) : land
  const tile = { i, j, x, z, kind, land, grid, props: [], movers: [], objects: [], age }
  let list = tile.props
  function add(type, ...p) {
    list.push([type, ...p])
  }
  const box = (...p) => add('box', ...p)
  function obj(type, x, z, w, h, d, color) {
    const o = { type, x, z, w, h, d, color, parts: [], hit: false, tile }
    tile.objects.push(o)
    list = o.parts
    return o
  }
  function end() {
    list = tile.props
  }
  function mover(type, x, z, w, h, d, color, dir) {
    const o = {
      type,
      x,
      z,
      w,
      h,
      d,
      color,
      dir,
      origin: z,
      offset: r() * 15,
      hit: false,
      tile,
    }
    if (type === 'car') o.taxi = color === autos[1]
    tile.movers.push(o)
    return o
  }
  function pedestrian(X, Z, dir, crossing = false) {
    // Use the same single colour draw as before so the rest of the block is unchanged.
    const variant = (i + j + (dir > 0 ? 1 : 0)) & 1
    const palette = outfits[age]
    const color = palette[2 * Math.floor(r() * palette.length / 2) + variant]
    const o = mover('person', X, Z, crossing ? .65 : .7, crossing ? 1.72 : 1.74, crossing ? .66 : .7, color, dir)
    o.variant = variant
  }
  function tree(X, Z, scale = 1) {
    const H = scale * (3.3 + r() * 2.7),
      c = age === 3 ? 0xc3e8f3 : pick(leaves)
    const o = obj('tree', X, Z, 1, H, 1, c)
    box(X, H * 0.28, Z, 0.32 * scale, H * 0.56, 0.34 * scale, 0x70473e)
    // Keep the placement RNG unchanged. The staggered crowns give passing
    // trees separate leading edges even when several trunks line up.
    const tilt = r() * .5
    if (age === 3 || (kind === 'forest' && tilt < .24)) {
      o.variety = 'fir'
      const needles = age === 3 ? c : tilt < .12 ? 0x34635b : 0x315745
      for (let k = 0; k < 3; k++) {
        const w = H * (.46 - k * .083)
        add('peak', X, H * (.43 + .18 * k), Z, w, .42 * H, w, needles, k + tilt)
      }
    } else {
      o.variety = 'maple'
      // Forked branches and a spreading, lobed maple crown.
      add('tree', X, H * .78, Z, H * .51, H * .48, H * .53, c, 0, tilt)
      for (let k = 0; k < 3; k++) {
        const angle = tilt * 12 + k * 2.1
        const offset = H * (.23 + .018 * k), dx = Math.sin(angle), dz = Math.cos(angle)
        add('box', X + dx * offset * .45, H * .49, Z + dz * offset * .45,
          .15 * scale, H * .33, .16 * scale, 0x70473e, angle, .79)
        add('maple', X + dx * offset, H * (.58 + .055 * k), Z + dz * offset,
          H * .43, H * .39, H * .48, c, angle, tilt)
      }
    }
    add('dark', X + 1, 0.052, Z + 0.4, 2.95 * scale, 0.016, 1.15 * scale, 0x383950, -0.39)
    end()
  }
  function pole(X, Z, sign) {
    obj('pole', X, Z, 0.32, 6.6, 0.32, 0x39415d).lamp = true
    box(X, 3, Z, 0.116, 6, 0.116, 0x31394e)
    box(X, 0.47, Z, 0.28, 0.94, 0.28, 0x31394e)
    box(X - sign * 0.87, 6.25, Z, 2, 0.117, 0.132, 0x38425e, 0, 0, -0.29 * sign)
    box(X - sign * 2.01, 6.51, Z, 0.91, 0.18, 0.38, 0x333753)
    add('glow', X - sign * 2.01, 6.406, Z, 0.85, 0.047, 0.36, 0xffedac)
    if (age === 0) {
      box(X + sign * 0.54, 4.39, Z, 1.24, 0.078, 0.082, 0x212a41)
      box(X + sign * 0.63, 3.46, Z, 1, 1.8, 0.086, sign === 1 ? 0xee5232 : 0x226d91)
      for (let a = 0; a < 3; a++)
        box(X + sign * 0.63, 3.95 - a * 0.27, Z + 0.055, 0.56, 0.12, 0.03, 0xffd975, 0, 0, -0.18)
    }
    end()
  }
  function building(X, Z, W, D, H, c, landmark) {
    if (age === 1) c = pick([0x9f4936, 0x835043, 0xa1593b, 0x9b604b])
    const o = obj('tower', X, Z, W, H, D, c)
    if (age === 2) {
      box(X, H * 0.5, Z, W, H, D, 0xd8a171)
      const levelsAtSite = landmark ? 4 + Math.floor(r() * 3) : 1
      // One temple precinct per town, with occasional secondary pagodas.
      // Preserve the introductory skyline and all building footprints.
      const district = (X > x ? 2 : 0) + (Z > z ? 1 : 0)
      const levels = Math.hypot(i,j) < 3.6 || district === Math.floor(hash(i,j,718)*4) ||
        hash(i,j,719+district) < .12 ? levelsAtSite : 1
      pagoda(add, X, H, Z, W + 3, levels)
      o.landmark = levels > 1
      for (let m = -1; m <= 1; m++) {
        box(X + m * 5, H * .5, Z, .65, H, D + .7, 0xac2e21)
        box(X, H * .5, Z + m * 5, W + .7, H, .65, 0xac2e21)
      }
      box(X, H - 1, Z, W + .58, 1.3, D + .58, 0x7e2620)
      for (const side of [-1, 1]) {
        box(X + side * 2.45, 2, Z, 3.1, 4, D + .1, 0x602c2a)
        box(X, 2, Z + side * 2.45, W + .1, 4, 3.1, 0x602c2a)
      }
    } else if (age === 1) {
      add('tower', X, H * .5, Z, W, H, D, c)
      box(X, H, Z, W + .6, .7, D + .6, 0x443a40)
      box(X, 1, Z, W + .36, 2, D + .36, 0x50434a)
      o.landmark = landmark
      if (o.landmark) chimney(add, X + 3, H, Z, 12 + r() * 16)
      else for (let k = -1; k <= 1; k++)
        box(X + k * 4.5, H + .65, Z, 4.7, .9, D, 0x615961, 0, 0, .32)
    } else {
      add('tower', X, H * 0.5, Z, W, H, D, c)
      box(X, H - 0.12, Z, W + 0.45, 0.23, D + 0.4, c)
      if (r() > 0.32) box(X + W * 0.34, H + 0.44, Z + D * 0.34, W * 0.21, 0.88, D * 0.19, 0x596078)
      if (r() > 0.4) {
        box(X + W * 0.34, H + 3.2, Z + D * 0.34, 0.23, 6.4, 0.23, 0x454661)
        o.antenna = o.parts.at(-1)
      }
      box(X, 3.91, Z, W + 0.55, 0.49, D + 0.55, 0x3e425c)
      const band = pick([0xfc6133, 0xffc051, 0x30a3b5, 0xd84b45, 0x2c4d7f])
      box(X, 3.16, Z, W + 0.28, 0.81, D + 0.25, band)
    }
    // A broken building leaves a clear path beneath its upper floors.
    o.roof = H > 12 ? H - 7 : 0
    end()
  }
  if (kind === 'city') {
    const road = age === 2 ? 0xb7936b : age === 1 ? 0x54494b : 0x373c53
    add('ground', x, -0.12, z, 96, 0.24, 96, road)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const a = x + sx * 29,
          b = z + sz * 29
        add('ground', a, 0.008, b, 38, 0.046, 38, age === 2 ? 0xc8a673 : age === 1 ? 0x75635d : 0x89869a)
        add('ground', x + sx * 10.1, 0.037, b, 0.35, 0.045, 38, 0xf0c499)
        add('ground', a, 0.037, z + sz * 10.1, 38, 0.045, 0.35, 0xf0c499)
        if (!age) {
          // Paired retroreflectors at the actual lane edges, on both axes.
          for (let k = 0; k < 4; k++) {
            const at = 16 + k * 9
            add('glow', x + sx * 4.73, .039, z + sz * at, .13, .052, .22, 0xffefc4)
            add('glow', x + sx * at, .039, z + sz * 4.73, .22, .052, .13, 0xffefc4)
          }
          for (let k = 0; k < 6; k++) {
            add('ground', x + sx * 5, 0.011, z + sz * (15.8 + k * 6), 0.153, 0.018, 3.16, 0xf7e4c6)
            add('ground', x + sx * (15.8 + k * 6), 0.011, z + sz * 5, 3.16, 0.018, 0.153, 0xf7e4c6)
            add('ground', x + sx * (0.8 + k * 1.5), 0.01, z + sz * 11.4, 0.82, 0.017, 2.4, 0xece0cf)
            add('ground', x + sx * 11.4, 0.01, z + sz * (0.8 + k * 1.5), 2.4, 0.017, 0.82, 0xece0cf)
          }
          add('ground', x + sx * 0.16, 0.012, z + sz * 30.75, 0.126, 0.016, 34.5, 0xffc459)
          add('ground', x + sx * 30.75, 0.012, z + sz * 0.16, 34.5, 0.016, 0.126, 0xffc459)
          add('ground', x + sx * 9.42, 0.011, b, 0.15, 0.018, 38, 0xf3dbac)
          add('ground', a, 0.011, z + sz * 9.42, 38, 0.018, 0.15, 0xf3dbac)
          add('ground', x + sx * 4.86, 0.011, z + sz * 13.35, 8.9, 0.018, 0.32, 0xf8e5cf)
        }
        // Each historic block has a potential landmark site.
        const high = age ? Math.floor(r() * 4) : -1
        for (let m = 0; m < 2; m++)
          for (let n = 0; n < 2; n++) {
            const H = age === 2 ? 5 + r() * 7 : age === 1 ? 9 + r() * 12 : 9 + Math.pow(r(), 1.6) * 43
            building(
              x + sx * (22.7 + m * 17),
              z + sz * (22.7 + n * 17),
              14 + r() * 2,
              14 + r() * 2,
              H,
              pick(paint),
              high === m * 2 + n,
            )
          }
        for (const f of [17, 30, 43]) tree(x + sx * 11.62, z + sz * f)
        tree(x + sx * 20, z + sz * 11.5, 0.9)
        if (!age) {
          pole(x + sx * 10.66, z + sz * 24, sx)
          pole(x + sx * 10.66, z + sz * 46, sx)
          const side = x + sx * 10.55,
            at = z + sz * 10.55
          obj('pole', side, at, 0.4, 5.445, 0.4, 0x38435b).signal = true
          box(side, 2.65, at, 0.21, 5.3, 0.21, 0x2e3853)
          box(side - sx * 2.25, 5.2, at, 4.68, 0.14, 0.14, 0x263047)
          box(side - sx * 4.35, 4.73, at, 0.52, 1.43, 0.47, 0x212334)
          for (let n = -1; n <= 1; n++)
            add(
              'glow',
              side - sx * 4.35,
              4.73 + n * 0.42,
              at + 0.24,
              0.313,
              0.302,
              0.04,
              n === -1 ? 0x47ffbf : 0x714751,
            )
          end()
          const start = i === 0 && j === 0
          mover(
            'car',
            x + sx * 7.33,
            z + sz * (start ? (sx > 0 ? 17 : 21) : 17 + r() * 20),
            2.06,
            1.58,
            4.46,
            start ? (sx < 0 ? autos[1] : autos[0]) : pick(autos),
            sx,
          )
          if (!start || sz < 0)
            mover('car', x + sx * 2.7, z + sz * (20 + r() * 19), 1.84, 1.38, 4.1, pick(autos), sx)
        }
        pedestrian(x + sx * 12.65, z + sz * (14 + r() * 22), sx)
        if (sz === 1) pedestrian(x + sx * (3 + r() * 5), z + 11.45, -sx, true)
      }
  } else {
    const water = kind === 'sea',
      ice = age === 3,
      lava = age === 6
    const color = lava
      ? 0xae422b
      : ice
        ? 0xd2e2ed
        : water || kind === 'beach' || kind === 'desert'
          ? 0xedbf72
          : age >= 5
            ? 0x9b664a
            : kind === 'ridge'
              ? 0xb9925a
              : kind === 'plain'
                ? 0xb2b952
                : 0x689c51
    tile.color = color
    if (!grid) add(lava ? 'lava' : 'ground', x, -0.11, z, 96, 0.22, 96, color)
    const alpine = land?.ridge && (kind === 'ridge' || kind === 'forest')
    if (water) {
      if (age === 4 && (Math.hypot(i, j) < INTRO_RADIUS || hash(i, j, 735) < .63)) {
        const X = x + r() * 44 - 22,
          Z = z + r() * 44 - 22
        mover('beast', X, Z, 7, 6, 16, 0x246063, 1)
      }
      if (r() < 0.51 && age < 4 && hasLiquidWater(age)) {
        const X = x + r() * 40 - 20
        const boat = obj('boat', X, z, 5, 6, 11, 0xc69261)
        box(X, .78, z, 4.8, 2.44, 11, 0x934c32)
        box(X, 2.17, z, 4.7, 0.55, 10.6, 0xe9dfcf)
        if (!age) box(X, 3.06, z, 4, 2, 5, 0xeeeae5)
        else {
          box(X, 6, z, 0.25, 10, 0.25, 0x613e28)
          box(X + 1.8, 6.8, z, 3.6, 6, 0.22, 0xffd493)
        }
        fitBoat(boat,age)
        tile.boat=boat
        end()
      }
    } else if (kind === 'desert') {
      desert(tile)
    } else if (alpine || land?.inland) {
      woodland(tile)
    } else {
      // Consume the same random draws even for omitted rocks, so the
      // surviving herds keep their original paths.
      const open = (kind === 'plain' || kind === 'beach') && Math.hypot(i, j) >= INTRO_RADIUS
      const trees = age >= 5 ? 0 : kind === 'forest' ? 35 : 4
      let rockEnd = age === 4 ? 45 : 54
      if (age >= 5) {
        const patch = hash(i, j, 726)
        rockEnd = open ? 4 + Math.floor(patch * 5) : 7 + Math.floor(patch * 7)
      } else if (ice && open) rockEnd = trees + 5 + Math.floor(hash(i, j, 727) * 5)
      for (let n = 0; n < (kind === 'forest' ? 54 : 15); n++) {
        const X = x + (r() - 0.5) * 91,
          Z = z + (r() - 0.5) * 91
        if (n < trees) tree(X, Z, age === 4 ? 2 : 0.9 + r() * 0.6)
        else {
          const h = 0.3 + r() * 1.2
          // Bare former forests used to turn every tree slot into a boulder.
          // Leave rock fields on the ridges, and gaps across open ground.
          if (n >= rockEnd) continue
          const tone = age >= 5 ? 0x4c3035 : ice ? 0x96b6cb : 0x88776a
          obj('rock', X, Z, h * 1.3, h, h * 1.2, tone)
          add('stone', X, 0.29 * h, Z, h * 1.64, h, h * 1.5, tone, 1)
          end()
        }
      }
      if (!lava && age !== 3) {
        for (let k = 0; k < 46; k++) {
          const X = x + (r() - 0.5) * 94,
            Z = z + (r() - 0.5) * 94,
            h = 0.18 + r() * 0.55
          if (kind === 'beach' || age >= 5)
            add('stone', X, 0, Z, h * 2.1, h, h, kind === 'beach' ? 0xcaa565 : 0x895c50)
          else add('peak', X, h * 0.35, Z, h * 0.93, h, h * 0.65, k % 3 === 0 ? 0xcab646 : 0x73802d, k)
        }
      }
    }
    // Keep pairs together. Alpine slopes and dunes have fewer grazing sites.
    // Leave some open ice past the starting rings for solitary grazers.
    const plainGrazing = ice && Math.hypot(i, j) >= INTRO_RADIUS ? .43 : .64
    const grazing = kind === 'ridge' || kind === 'desert' ? .23 : kind === 'plain' ? plainGrazing : .51
    if (!water && (age === 4 || age === 3) &&
        (Math.hypot(i,j) < 3.6 || hash(i,j,722+age) < grazing)) {
      for (let k = 0; k < 2; k++)
        mover('animal', x + r() * 44 - 22, z + r() * 40 - 20, 4, 6, 8, ice ? 0x7a4d3d : 0x658d3b, 1)
    }
  }
  if (land?.inland && age < 6) {
    // Leave a clear channel, including room for the animals to turn at the bank.
    tile.objects = tile.objects.filter(o => shoreDistance(land, o.x, o.z) < -Math.max(3, o.w))
    tile.movers = tile.movers.filter(o => shoreDistance(land, o.x, o.z) < -9)
    tile.props = tile.props.filter(a => shoreDistance(land, a[1], a[3]) < -1)
    if (age < 5 && age !== 3) {
      list = tile.props
      for (let k = 0; k < 100; k++) {
        const X = x + (r() - .5) * 93, Z = z + (r() - .5) * 93
        const d = shoreDistance(land, X, Z)
        if (d > -.6 || d < -5) continue
        const h = .48 + r() * 1.14
        for (let n = -1; n <= 1; n++)
          add('reed', X + n*.2, h*.4*(1 - .2*Math.abs(n)), Z, .28, h*(1 - .2*Math.abs(n)), .23,
            n === 0 ? 0xb7b94d : 0x67924c, r()*3, .21, -.28*n)
      }
    }
  } else if (land?.shore && age < 6) {
    // Leave the tidal zone clear of trunks and ground cover.
    tile.objects = tile.objects.filter(o => o.type !== 'tree' || shoreDistance(land, o.x, o.z) < -8)
    tile.props = tile.props.filter(a => a[0] === 'stone' || shoreDistance(land, a[1], a[3]) < -5)
  }
  if (land) {
    for (const a of tile.props) a[2] += elevation(land, a[1], a[3])
    for (const o of tile.objects) {
      o.y ??= elevation(land, o.x, o.z)
      // Use one anchor per tree so its branches stay attached on a slope.
      if (o.parts.at(-1)[0] === 'dark') o.parts.pop()
      for (const a of o.parts) a[2] += o.y
    }
  }
  // Ground cover keeps its original instance and bends about the root.
  for (const a of tile.props) {
    const [type,x,y,z,w,h] = a
    if (type === 'stone') {
      tile.pebbles ??= new Map()
      tile.pebbles.set(a,{ tile, part:a })
      continue
    }
    if (type !== 'peak' && type !== 'reed' && type !== 'shrub') continue
    const kind = type === 'peak' ? 'grass' : type
    const root = y - h * (kind === 'grass' ? .35 : kind === 'reed' ? .4 : .18)
    tile.cover ??= new Map()
    tile.cover.set(a, { tile,x,y:root,z,w,h,kind,parts:[a],slots:[] })
  }
  if (!age && kind === 'city') street(tile)
  if (age === 4) populateLake(tile)
  if (age === 3 || age === 4) placeAnimals(tile)
  if (age === 4) primeval(tile)
  // Keep the landmark catalogue intact. Ships, mills and temples
  // have their own collision and damage states.
  const registered = age === 1 || age === 2 ? new Set() : null
  tile.landmarks = landmarks(tile, (X,Y,Z,parts) => {
    const wall = parts.find(a => a[0]==='tower')
    const o = wall ? obj('tower', X, Z, wall[4], wall[2]+wall[5]*.5-Y, wall[6], wall[7])
      : obj('tower', X, Z, 9, 8, 9, 0xc84122)
    o.y = Y
    o.landmark = true
    o.parts = parts
    for (const a of parts) registered.add(a)
  }, (X,Y,Z,parts) => {
    tile.turbines ??= []
    tile.turbines.push(makeTurbine(tile,X,Y,Z,parts))
  }, (X, Z, model) => {
    const ship = model.masts ? obj('sailboat', X, Z, 6.26, 21, 18.8, 0x794228)
      : obj('steamer', X, Z, 6.26, 14.29, 18.8, 0x26374c)
    Object.assign(ship, model, { y: 0, damage: 0, landmark: true })
    tile.ships ??= []
    tile.ships.push(ship)
    for (const a of model.parts) registered.add(a)
  })
  if (tile.turbines) tile.scenery = []
  if (registered?.size) tile.scenery = tile.landmarks.filter(a => !registered.has(a))
  if (age === 3) {
    glacierField(tile)
    iceWalkers(tile)
  }
  if (age === 4) makeFlock(tile)
  if (age === 5) volcanicField(tile)
  if (age === 6) basaltField(tile)
  populateGiants(tile)
  if (age === 2) {
    seedOxCart(tile)
    seedHorse(tile)
    seedStall(tile)
    seedPaifang(tile)
    seedLantern(tile)
    seedGranary(tile)
  }
  if (age === 1) {
    seedCoach(tile)
    seedMotor(tile)
    seedWagon(tile)
    seedWaterTower(tile)
    seedBoiler(tile)
    seedBarrel(tile)
    seedCoalPile(tile)
  }
  if (age === 3) {
    seedSaber(tile)
    seedRhino(tile)
    seedDeer(tile)
    seedBear(tile)
    seedCamp(tile)
    seedIcicles(tile,peakHit)
    seedFloe(tile)
  }
  if (age === 6) {
    seedIron(tile)
    seedFountain(tile)
    seedPlate(tile)
    seedBubble(tile)
    seedCluster(tile)
    seedCrater(tile)
  }
  if (age === 5) {
    seedBombs(tile)
    seedSulfur(tile)
    seedSmoker(tile)
    seedArch(tile)
    seedDome(tile)
    seedPumice(tile)
  }
  return tile
}
export function drawMover(batch, o, t, age, near) {
  const { x, z, dir: s, color: c, type } = o
  if (type==='coalWagon') return drawWagon(batch,o,near,t)
  if (o.motor) return drawMotor(batch,o,near,o.hit && !o.skid ? t : 0)
  if (type === 'oxCart') return drawOxCart(batch,o,near,t)
  if (type === 'coach') return drawCoach(batch,o,near,t)
  if (type === 'person') return drawPerson(batch, o, near)
  if (type !== 'car') return drawAnimal(batch, o, near)
  const turn = o.turn || 0, sin = Math.sin(turn), cos = Math.cos(turn)
  function part(type, X, y, Z, w, h, d, color, rx = 0) {
    batch.put(type, x + X*cos + Z*s*sin, y + (o.y || 0), z + Z*s*cos - X*sin,
      w, h, d, color, turn, rx*s)
  }
  const cube = (X,y,Z,w,h,d,color,rx) => part('box',X,y,Z,w,h,d,color,rx)
  const glow = (X,y,Z,w,h,d,color) => part('glow',X,y,Z,w,h,d,color)
  const taxi = o.taxi,
    black = 0x1e2235
  if (!o.hit && !o.tipped) batch.put('dark', x + 0.44, 0.033, z + 0.23, 2.94, 0.026, 4.55, 0x303449, turn)
  cube(0, 0.65, 0, 2.05, 0.72, 4.45, c)
  cube(0, 1.24, 0.13, 1.76, 0.62, 2.7, 0x293957)
  cube(0, 1.58, 0.17, 1.8, 0.115, 2.42, c)
  if (!near) return
  cube(0, 1.25, -1.34, 1.76, 0.7, 0.153, 0x405476, -0.6)
  cube(0, 1.25, 1.55, 1.75, 0.67, 0.14, 0x27354c, 0.43)
  cube(0, 0.365, 2.24, 2, 0.15, 0.1, black)
  cube(0, 0.652, 2.24, 0.49, 0.224, 0.035, 0xffecbf)
  cube(0, 0.58, -2.24, 1.11, 0.27, 0.08, black)
  if (taxi) glow(0, 1.75, 0, 0.61, 0.23, 0.31, 0xffd66a)
  for (const a of [-1, 1]) {
    cube(0.884 * a, 1.25, 0.29, 0.07, 0.59, 0.122, c)
    cube(1.051 * a, 1.08, -0.9, 0.22, 0.159, 0.19, c)
    glow(a * 0.69, 0.82, 2.244, 0.56, 0.235, 0.05, 0xff2414)
    glow(a * 0.754, 0.84, -2.24, 0.484, 0.195, 0.04, 0xfff7b2)
    for (const l of [-1, 1]) {
      cube(a * 0.96, 0.346, l * 1.423, 0.24, 0.68, 0.724, black)
      cube(a * 1.09, 0.346, l * 1.423, 0.04, 0.35, 0.39, 0x9390a1)
    }
  }
}
// Only the owning tile draws and updates an object. Neighbours keep a
// reference for steps that finish on their side of a shared boundary.
function indexBorder(world, o) {
  const z = o.z
  const overhang = o.type==='tower' ? o.parts.find(a=>a[0]==='eave')?.[4]*.56 || 0 : 0
  const w = Math.max(o.w*.5,overhang)+.3, d = Math.max(o.d*.5,overhang)+.3
  for (let i = tileAt(o.x-w); i <= tileAt(o.x+w); i++)
    for (let j = tileAt(z-d); j <= tileAt(z+d); j++) {
      const tile = world.tiles.get(key(i,j))
      if (tile && tile !== o.tile && tile.age === world.age) tile.fringe.push(o)
    }
}

// Large silhouettes can enter view before their centre reaches the usual range.
const animalPadding = o => 12 * Math.max(0, o.size - 1)

// Fade the whole actor together. The home tile can be well outside the
// actor's radius, especially after a launch or at the end of a car lane.
function drawActor(world, batch, p, o, t, bird = false) {
  const animal = bird || wildlife(o)
  const extra = animal ? animalPadding(o) : 0
  const limit = (bird ? 190 : moverRange) + extra
  const distance = Math.hypot(o.x - p.x, o.z - p.z)
  if (distance >= limit) return
  const u = clamp((limit - distance) / 32)
  batch.opacity = u * u * (3 - 2 * u)
  const detail = detailRange + extra
  const margin = animal ? 14 * o.size : 4
  const draw = near => {
    if (bird) return drawFlyer(batch, o, near)
    if (o.skid || o.tipped) world.pressure.skid(batch, o)
    else if (o.roll || o.recoil) world.pressure.rock(batch, o)
    drawMover(batch, o, t, world.age, near)
    batch.transform = null
  }
  if (distance < detail + margin) {
    batch.band = detail
    draw(true)
  }
  if (distance > detail * .72 - margin) {
    batch.band = -detail
    draw(false)
  }
  batch.band = 0
  batch.opacity = 1
}

export class World {
  constructor(scene, record) {
    this.tiles = new Map()
    this.arrival = new Map()
    this.giants = []
    this.turbines = []
    this.peaks = []
    this.vents = []
    this.columns = []
    this.landscape = new Landscape(scene)
    this.ground = new Batches(scene)
    this.pebbles = new Pebbles()
    this.treeWind = new TreeWind()
    this.pressure = new PressureWave()
    this.pressure.record = record
    this.traffic = new Batches(scene)
    this.dirty = true
    this.age = -1
  }
  at(x, z) {
    return this.tiles.get(key(tileAt(x), tileAt(z)))
  }
  height(x, z) {
    const tile=this.at(x,z)
    if(tile?.floe)return floeHeight(tile.floe,x,z)
    return plateHeight(tile?.plate,x,z,elevation(tile?.land,x,z))
  }
  // During the fixed-speed approach, build at most one next-era tile per frame.
  // Keep it out of the live collision/traffic lists until the actual crossing.
  prepareArrival(p) {
    if (p.age >= 6 || !(p.untilSwap > 0 && p.untilSwap <= 2)) return
    const distance = p.untilSwap * p.v
    const i = tileAt(p.x + distance * Math.sin(p.yaw))
    const j = tileAt(p.z - distance * Math.cos(p.yaw))
    if (this.arrivalI !== i || this.arrivalJ !== j) {
      this.arrivalI = i
      this.arrivalJ = j
      for (const [id, tile] of this.arrival)
        if (Math.abs(tile.i-i)>2 || Math.abs(tile.j-j)>2) this.arrival.delete(id)
    }
    if (this.arrival.size === 25) return
    for (let a = i-2; a <= i+2; a++) for (let b = j-2; b <= j+2; b++) {
      const id = key(a,b)
      if (this.arrival.has(id)) continue
      const tile = generate(a, b, p.age+1, this.tiles.get(id))
      if (tile.grid) tile.surface = bakeSurface(tile)
      this.arrival.set(id, tile)
      return
    }
  }
  refresh(p, age, force = false) {
    const i = tileAt(p.x),
      j = tileAt(p.z)
    if (!force && this.i === i && this.j === j && this.age === age) return
    if (force || age === 7) this.arrival.clear()
    const crossing = age !== this.age
    this.i = i
    this.j = j
    if (force || age !== this.age) {
      this.pebbles.active.clear()
      this.treeWind.reset()
      this.pressure.reset(age)
      this.cars = new Traffic()
    }
    this.age = age
    this.landDirty = this.dirty = true
    for (const [id, t] of this.tiles)
      if (Math.abs(t.i - i) > 3 || Math.abs(t.j - j) > 3 || age === 7) this.tiles.delete(id)
    this.giants.length = 0
    this.turbines.length = 0
    this.peaks.length = 0
    this.vents.length = 0
    this.columns.length = 0
    if (age === 7) return
    for (let a = i - 2; a <= i + 2; a++)
      for (let b = j - 2; b <= j + 2; b++) {
        const id = key(a, b),
          old = this.tiles.get(id)
        if (old?.age === age) continue
        const ready = crossing && this.arrival.get(id)
        const now = ready?.age === age ? ready : generate(a, b, age, old)
        // The predicted tile may have been built before its predecessor was
        // streamed. Preserve the live grid identity for unchanged terrain.
        if (ready === now && old) {
          const land = old.crater ? old.originalLand : old.land
          if (now.crater) now.originalLand = land
          else {
            now.land = land
            if (now.kind !== 'sea') now.grid = land
            else if (old.kind === 'sea') now.grid = old.grid
          }
        }
        if (old) {
          // Keep a demolished lot clear when a house rewinds to a granary.
          const lotKey=o=>(o.type==='granary'?'tower':o.type)+o.x+'_'+o.z
          const broken = new Map()
          for (const o of old.objects)
            if (o.hit || o.damage) broken.set(lotKey(o), o)
          for (const o of now.objects) {
            const previous = broken.get(lotKey(o))
            if (!previous) continue
            o.hit = previous.hit
            o.damage = (age === 1 || age === 2) && o.hit && o.type === 'tower' ? 3 : previous.damage
            if (age === 2 && o.type === 'tower' && o.damage && !o.hit) {
              o.brokenEaves = previous.brokenEaves ?? 0
              o.looseSide = previous.looseSide ?? (o.brokenEaves ? null : 0)
            }
          }
        }
        this.tiles.set(id, now)
      }
    if (crossing) this.arrival.clear()
    for (const tile of this.tiles.values()) tile.fringe = []
    for (const tile of this.tiles.values()) {
      if (tile.age !== age) continue
      if (tile.giants && Math.abs(tile.i-i)<=2 && Math.abs(tile.j-j)<=2) this.giants.push(...tile.giants)
      for (const o of tile.objects) if (o.type === 'rock' || (age===2 && o.type==='tower')) indexBorder(this,o)
    }
    // Cars and animals can straddle a tile edge after turning or landing.
    // Only the entries after the fixed obstacles need rebuilding each frame.
    for (const tile of this.tiles.values()) tile.fixedFringe=tile.fringe.length
    // Tall landmarks can extend into a neighbouring tile.
    const field = ['turbines',null,null,'peaks',null,'vents','columns'][age]
    if (field) for (const tile of this.tiles.values()) {
      if (tile[field] && tile.age === age && Math.abs(tile.i-i)<=2 && Math.abs(tile.j-j)<=2)
        this[field].push(...tile[field])
    }
  }
  draw(p, t, dt = 0, moved = 0, reduced = false) {
    if (this.landDirty) {
      const visible = []
      for (const tile of this.tiles.values())
        if (tile.grid && Math.abs(tile.i - this.i) <= 2 && Math.abs(tile.j - this.j) <= 2) visible.push(tile)
      this.landscape.sync(visible, this.tiles.get(key(this.i, this.j)))
      this.landDirty = false
    }
    const b = this.ground
    const rebuilt = this.dirty
    if (rebuilt) {
      b.reset()
      for (const o of this.turbines) drawTurbine(b,o)
      for (const o of this.peaks) drawPeak(b,o)
      for (const tile of this.tiles.values()) {
        if (Math.abs(tile.i - this.i) > 2 || Math.abs(tile.j - this.j) > 2) continue
        const far = Math.max(Math.abs(tile.i - this.i), Math.abs(tile.j - this.j)) === 2
        for (const a of tile.scenery ?? tile.landmarks ?? []) b.put(...a)
        if (tile.vents) for (const v of tile.vents) drawVent(b,v)
        if (tile.columns) for (const column of tile.columns) drawColumn(b,column)
        for (const a of tile.props) {
          const small = a[4] <= 9 && a[6] <= 9
          if (far && small) continue
          // Road paint and ground cover have faded before the near ring ends.
          b.band = small ? detailRange : 0
          const slot = b.put(...a)
          b.band = 0
          const pebble = tile.pebbles?.get(a)
          if (pebble) pebble.slot = slot
          const plant = tile.cover?.get(a)
          if (plant) plant.slots[0] = slot
        }
        for (const o of tile.vegetation ?? tile.objects) {
          if (o.halves || o.type==='floe' || o.type==='pumice' || o.type==='magmaBubble') continue
          if (far && !o.landmark && !inReach(this.i, this.j, o.x, o.z, horizon + 16)) continue
          if (o.type==='granary') {drawGranary(b,o);continue}
          if (o.type==='stoneLantern') {drawLantern(b,o);continue}
          if (o.type==='paifang') {drawPaifang(b,o);continue}
          if (o.type==='stall') {drawStall(b,o);continue}
          if (o.type==='coalPile') {drawCoalPile(b,o);continue}
          if (o.type==='barrel') {
            if(!o.tumble&&!o.hit)drawBarrel(b,o,this.pressure.time)
            continue
          }
          if (o.type==='boiler') {drawBoiler(b,o,!far);continue}
          if (o.type==='waterTower') {drawWaterTower(b,o,!far);continue}
          if (o.type==='iceCamp') {drawCamp(b,o,!far);continue}
          if (o.damage && drawDamage(b, o, false)) continue
          if (o.hit) {
            if (o.type === 'tower') {
              if (o.roof) {
                if (o.damage && tile.age !== 2) drawShell(b, o, false, 7)
                else {
                  b.put('tower', o.x, 7 + o.roof * 0.5, o.z, o.w, o.roof, o.d, o.color)
                  if (o.antenna) b.put(...o.antenna)
                }
                drawPosts(b,o)
              }
              b.put('ground', o.x, 0.065, o.z, o.w, 0.03, o.d, 0x514c60)
            }
            continue
          }
          if (o.type==='lavaDome') {
            drawDome(b,o,!far)
            continue
          }
          if (o.type==='iron' && !far)
            b.put('sandShadow',o.x,o.y+.04,o.z,16*o.s,1,12*o.s,0x140f24,o.yaw)
          if (o.type==='icicle' && !far)
            b.put('iceShade',o.x-o.s*Math.sin(o.yaw),o.y+.048,o.z-o.s*Math.cos(o.yaw),14*o.s,1,9*o.s,0x29578a,o.yaw)
          if (o.type==='crystalCluster' && !far) drawCrystalShadow(b,o)
          if (o.type==='sulfur' && !far) b.put(...o.shadow)
          if (o.type==='lavaArch' && !far) drawArchShadow(b,o)
          // Keep all ordinary silhouettes intact across tile boundaries.
          // Dense prehistoric foliage has a separate, overlapping low-poly crown.
          if (o.species) {
            if (o.h > 6) {
              b.band = -canopyRange
              b.put('stem', ...o.parts[0].slice(1))
              b.put(...o.distant)
              if (o.species === 'araucaria') b.put('treetop', ...o.parts[3].slice(1))
              b.band = 0
            }
            if (far) continue
            b.band = canopyRange
          }
          if (o.type === 'tree') {
            // Keep indices, not mesh references: growing a batch replaces its buffer.
            o.slots ??= []
            for (let i = 0; i < o.parts.length; i++) o.slots[i] = b.put(...o.parts[i])
            b.band = 0
          } else for (const a of o.parts) b.put(...a)
        }
      }
      b.flush()
      this.dirty = false
    }
    this.treeWind.update(this, p, dt, moved, reduced, rebuilt)
    this.pebbles.update(this, p, dt, moved, reduced, rebuilt)
    b.flushChanges()
    const d = this.traffic
    d.reset()
    for (const o of this.giants) drawGiant(d,o,this.pressure.time,reduced)
    for (const o of this.turbines) drawRotor(d,o,t)
    for (const tile of this.tiles.values()) {
      if (tile.boat && tile.age === this.age && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawShip(d,tile.boat,this.pressure.time)
      if (tile.ships && tile.age === this.age && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        for (const ship of tile.ships) drawShip(d,ship,this.pressure.time)
      if (tile.age !== this.age) continue
      if (tile.granary?.bursts && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawGranaryEffects(d,tile.granary,this.pressure.time)
      if (tile.stoneLantern?.bursts && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawLanternEffects(d,tile.stoneLantern,this.pressure.time)
      if (tile.paifang?.bursts && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawPaifangEffects(d,tile.paifang,this.pressure.time)
      if (tile.stall?.bursts && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawStallEffects(d,tile.stall,this.pressure.time)
      if (tile.coalPile?.bursts && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawPileEffects(d,tile.coalPile,this.pressure.time)
      if (tile.barrel && (tile.barrel.tumble||tile.barrel.hit) && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawBarrel(d,tile.barrel,this.pressure.time)
      if (tile.boiler && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawBoilerEffects(d,tile.boiler,this.pressure.time,reduced)
      if (tile.waterTower && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawTowerEffects(d,tile.waterTower,this.pressure.time)
      if (tile.camp && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawFire(d,tile.camp,this.pressure.time,reduced)
      if (tile.smoker && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawSpouts(d,tile.smoker,this.pressure.time,reduced)
      if (tile.bubble && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2) {
        const o=tile.bubble
        drawBubble(d,o,this.pressure.time,reduced,false,Math.hypot(o.x-p.x,o.z-p.z)>80)
      }
      if (tile.fountain && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2) {
        const o=tile.fountain
        drawFountain(d,o,this.pressure.time,reduced,false,Math.hypot(o.x-p.x,o.z-p.z)>80)
      }
      if (tile.floe && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)drawFloe(d,tile.floe)
      if (tile.pumice && Math.abs(tile.i-this.i)<=2 && Math.abs(tile.j-this.j)<=2)
        drawPumice(d,tile.pumice,p,this.pressure.time,reduced)
      if (tile.bombs) for (const o of tile.bombs) drawBomb(d,o,!reduced)
      if (tile.flock) for (const o of tile.flock) drawActor(this, d, p, o, t, true)
      if (tile.swimmers) for (const o of tile.swimmers)
        if (!o.hit) drawActor(this, d, p, o, t)
      for (const o of tile.movers)
        if (o.type==='coalWagon') {
          if (!o.hit || this.pressure.time-o.wreck.start<2.7) drawActor(this,d,p,o,this.pressure.time)
        } else if (o.type==='oxCart') {
          if (!o.hit || this.pressure.time-o.loss.start<3) drawActor(this,d,p,o,this.pressure.time)
        } else if (o.type==='coach') {
          if (!o.hit || this.pressure.time-o.loss.start<coachLifetime) drawActor(this,d,p,o,this.pressure.time)
        } else if (!o.hit || o.skid) drawActor(this, d, p, o, t)
    }
    for (const o of this.pressure.animals) drawActor(this, d, p, o, t)
    this.pressure.draw(d, drawMover)
    d.flush()
  }
  moveTraffic(p, t) {
    if (this.age === 0) this.cars.update(this.tiles, t)
    if (!this.age || this.age===3 || this.age===4)
      for (const tile of this.tiles.values()) tile.fringe.length=tile.fixedFringe
    for (const tile of this.tiles.values()) {
      if (tile.age!==this.age) continue
      if (Math.abs(tile.i - this.i) > 2 || Math.abs(tile.j - this.j) > 2) continue
      if (tile.swimmers) for (const o of tile.swimmers) roam(o,t)
      for (const o of tile.movers) {
        if (wildlife(o)) {
          roam(o,t,p)
          if (!o.hit) indexBorder(this,o)
          continue
        }
        // A sliding car clears the original lane immediately. Restore
        // its collision at the resting position, outside the traffic loop.
        if (o.skid && this.pressure.time >= o.skid.start + skidDuration) {
          o.x += o.skid.x
          o.z += o.skid.z
          if (o.skid.tip) o.tipped = o.skid.roll
          if (o.motor) motorBounds(o)
          o.skid = null
          o.parked = true
          o.hit = false
        }
        if (o.hit) continue
        if (o.type==='coalWagon') {
          driveWagon(o,t)
          continue
        }
        if (o.motor) {
          driveMotor(o,t)
          continue
        }
        if (o.type === 'coach') {
          driveCoach(o,t)
          continue
        }
        if (o.type==='oxCart') {
          driveOxCart(o,t)
          continue
        }
        if (o.type === 'person') {
          walkPerson(o,t)
          continue
        }
        if (!o.parked) this.cars.drive(o)
        indexBorder(this,o)
        if (tile.land) o.y = elevation(tile.land, o.x, o.z)
      }
    }
  }
}
