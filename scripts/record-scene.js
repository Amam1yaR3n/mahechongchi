// Only bundled by render-record-models.mjs. Draw real, intact objects in
// isolation, at a separate camera angle and scale for each silhouette.
import { drawGranary } from '../src/granary-model.js'
import { drawLantern } from '../src/lantern-model.js'
import { drawPaifang } from '../src/paifang-model.js'
import { drawStall } from '../src/market-model.js'
import { drawCoalPile } from '../src/coal-pile-model.js'
import { drawBarrel } from '../src/barrel-model.js'
import { drawBoiler } from '../src/boiler-model.js'
import { drawWaterTower } from '../src/tower-model.js'
import * as T from 'three'
import { DAWN, MAGMA, AURORA, ECLIPSE, RINGS, BINARY, PULSAR, BLACK_HOLE } from '../src/observatory.js'
import { DeepSpace } from '../src/space.js'
import { generate, drawMover } from '../src/world.js'
import { destructionKind } from '../src/destruction.js'
import { Batches, env } from '../src/graphics.js'
import { drawGiant } from '../src/giants/motion.js'
import { drawTurbine, drawRotor } from '../src/turbine.js'
import { drawShip } from '../src/ship.js'
import { drawFlyer } from '../src/pterosaur.js'
import { drawFloe } from '../src/ice-floe.js'
import { drawCamp, drawFire } from '../src/ice-camp.js'
import { drawPeak } from '../src/glacier.js'
import { drawSpouts } from '../src/hydrothermal.js'
import { drawDome } from '../src/lava-dome.js'
import { drawBubble } from '../src/magma-bubble.js'
import { drawFountain } from '../src/lava-fountain.js'
import { drawPumice } from '../src/pumice.js'
import { drawBomb } from '../src/lava-bomb.js'
import { drawVent } from '../src/volcanic.js'
import { drawColumn } from '../src/basalt.js'

// Old saves didn't distinguish these variants. Show both together.
const legacy = {
  tree: ['fir','maple'], rock: ['granite','sandstone'],
  car: ['sedan','taxi'], boat: ['skiff','motorboat'],
}

function samples() {
  const models = new Map()
  for (let age=0; age<7; age++) {
    for (const j of [0,-1,-2,-4,-5,-6,-8,-9,-10,-11,-12,-13,-14,-16,-19,-22,-153]) {
      for (const i of [0,1,-1]) {
        const tile = generate(i,j,age)
        for (const field of ['objects','growth','movers','giants','peaks','turbines','vents','bombs','columns','flock']) {
          for (const o of tile[field] ?? []) {
            const key = destructionKind(o)
            if (models.has(key)) continue
            if (key==='tower' && o.h<28 || key==='factory' && !o.landmark ||
                key==='maple' && o.color!==0xd85530 || key==='fir' && o.parts[0][0]!=='fir' ||
                key==='sedan' && o.color!==0xff493a || key==='vent' && !o.smoke.length) continue
            models.set(key, {o, age})
          }
        }
      }
    }
  }
  return models
}

function draw(b, o) {
  if (o.motor) return drawMover(b,o,0,1,true)
  if (o.model) return drawGiant(b, {...o, yaw:0}, .42, o.type==='whale')
  if (o.halves) return drawShip(b,o,.3)
  switch (o.type) {
    case 'turbine': drawTurbine(b,o); return drawRotor(b,o,(.23-o.blades[0][10])/.84)
    case 'granary': return drawGranary(b,o)
    case 'stoneLantern': return drawLantern(b,o)
    case 'paifang': return drawPaifang(b,o)
    case 'stall': return drawStall(b,o)
    case 'coalPile': return drawCoalPile(b,o)
    case 'barrel': return drawBarrel(b,o,0)
    case 'boiler': return drawBoiler(b,o,true)
    case 'waterTower': return drawWaterTower(b,o,true)
    case 'iceCamp':
      drawCamp(b,o,false)
      return drawFire(b,o,1,false,true)
    case 'coalWagon': case 'oxCart': case 'coach': return drawMover(b,o,0,1,true)
    case 'floe': return drawFloe(b,o,true)
    case 'iceberg': return drawPeak(b,o)
    case 'lavaBomb': return drawBomb(b,{...o,u:1,yaw:1.65,pitch:-.58,roll:.2},false)
    case 'magmaBubble': return drawBubble(b,o,0,false,true)
    case 'fountain':
      for (const part of o.parts) b.put(...part)
      return drawFountain(b,o,0,false,true)
    case 'pumice': return drawPumice(b,o,o,0,true,true)
    case 'lavaDome': return drawDome(b,o,false)
    case 'smoker':
      for (const part of o.parts) b.put(...part)
      return drawSpouts(b,o,0,true,true)
    case 'vent': return drawVent(b,o)
    case 'basalt': return drawColumn(b,o)
    case 'pterosaur': return drawFlyer(b,{...o,yaw:0},true)
    case 'horse': return drawMover(b,o,0,2,true)
    case 'caveBear':
      return drawMover(b,{...o,yaw:0,phase:7,stride:.13,walk:1,rear:0},0,3,true)
    case 'giantDeer':
      return drawMover(b,{...o,yaw:0,phase:1.74,stride:.22,walk:.83},0,3,true)
    case 'woollyRhino':
      return drawMover(b,{...o,yaw:0,phase:4.1,stride:.15,walk:.87},0,3,true)
    case 'person': case 'car': case 'animal': case 'beast': case 'saberCat':
      return drawMover(b,{...o,dir:1,yaw:0,phase:.5,stride:.9,walk:.8},.5,o.tile.age,true)
    default: for (const part of o.parts) if (part[0]!=='dark') b.put(...part)
  }
}

const views = {
  lamp:[.22,.18], signal:[2.87,.12], wheel:[.36,.13], person:[2.57,.14], statue:[.45,.13],
  train:[.33,.25], airliner:[.76,.77], pterosaur:[.46,.82], octopus:[.12,.26],
  whale:[1,.47], beast:[1.2,.55], mosasaur:[1.12,.42], sauropod:[1.25,.2],
  rex:[1.14,.21], ankylosaur:[1,.49], triceratops:[.96,.35], mammoth:[.94,.29], saberCat:[.94,.19], woollyRhino:[1.14,.23], giantDeer:[.61,.19], caveBear:[.85,.18],
  raft:[.3,.94], cycad:[.55,.6], fiddlehead:[.55,.44], vent:[.8,.42],
}

export function render(keys, columns) {
  const models = samples(), size = 144
  const atlas = document.createElement('canvas')
  atlas.width = columns*size
  atlas.height = Math.ceil(keys.length/columns)*size
  const ctx = atlas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  const renderer = new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(size*3,size*3)
  const scene = new T.Scene(), b = new Batches(scene)
  const put = b.put.bind(b)
  let smoke
  b.put = (type,...args) => {
    if (type==='smoke' && ++smoke>2) return
    if (!['dark','sandShadow','waterSheet'].includes(type)) return put(type,...args)
  }
  const camera = new T.OrthographicCamera(-1,1,1,-1,.01,60)
  const position = new T.Vector3(), matrix = new T.Matrix4()
  env.hero.value.set(0,100,0)
  const planets={rockPlanet:DAWN,magmaPlanet:MAGMA,icePlanet:AURORA,eclipsePlanet:ECLIPSE,ringPlanet:RINGS,binaryStars:BINARY,pulsar:PULSAR,blackHole:BLACK_HOLE}
  const isPlanet=key=>key in planets
  function thumbnail(key) {
    if (isPlanet(key)) {
      const sky = new DeepSpace(), system=sky.director.systems[0]
      system.index=planets[key]
      system.variation=system.clock=0
      system.opacity=1
      system.bodies[0].set(0,0,0,1)
      system.bodies[1].set(0,0,0,.001)
      const view = new T.PerspectiveCamera(46,1,.01,20)
      if(system.index===BLACK_HOLE) {
        view.position.set(0,0,9)
        view.up.set(.27,1,0)
      } else if(system.index===PULSAR) {
        view.position.set(-1.3,2.1,10.8)
        view.up.set(.24,1,0)
      } else if(system.index===BINARY) {
        system.bodies[0].set(-.54,.22,0,.66)
        system.bodies[1].set(.75,-.28,0,.42)
        view.position.set(0,0,3.41)
      } else if(system.index===RINGS) {
        view.position.set(-4.5,2.56,2.99)
        view.up.set(.27,1,0)
      } else if(system.eclipse) view.position.set(1.31,-.13,3.09)
      else view.position.set(-2.52,1.34,.54)
      view.lookAt(0,0,0)
      view.updateMatrixWorld()
      system.eye.copy(view.position)
      system.frame.setFromMatrix4(view.matrixWorld)
      system.mesh.visible=true
      system.aurora.visible=system.icy
      if (system.icy) system.aurora.approach(system)
      renderer.render(system.mesh,view)
      return renderer.domElement
    }
    if (!models.has(key)) throw Error('No model for ' + key)
    const {o,age} = models.get(key)
    env.age.value = age
    b.reset()
    smoke = 0
    b.collision = key==='train' // omit the long track behind the carriages
    draw(b,o)
    b.flush()
    const [yaw,pitch] = key==='turbine' ? [o.yaw+Math.PI+.14,.09] :
      key==='granary' ? [o.yaw+Math.PI+.36,.118] :
      key==='stoneLantern' ? [Math.PI+.27,.144] :
      key==='paifang' ? [o.yaw+Math.PI+.21,.1] :
      key==='stall' ? [o.yaw+Math.PI-.46,.187] :
      key==='coalPile' ? [o.yaw+Math.PI-.534,.281] :
      key==='barrel' ? [o.yaw+Math.PI+.32,.321] :
      key==='boiler' ? [o.yaw+Math.PI+.718,.219] :
      key==='waterTower' ? [o.yaw+Math.PI+.48,.152] :
      key==='coalWagon' ? [Math.PI-.89,.315] :
      key==='motorcar' ? [o.yaw+Math.PI+.78,.258] :
      key==='horse' ? [o.yaw+Math.PI+1,.175] :
      key==='oxCart' ? [o.yaw+Math.PI+1.04,.24] :
      key==='coach' ? [o.yaw+Math.PI-.94,.24] :
      key==='floe' ? [o.yaw+Math.PI+.49,.72] :
      key==='icicle' ? [o.yaw+Math.PI+.32,.11] :
      key==='iceCamp' ? [o.yaw+Math.PI+.57,.29] :
      key==='craterRim' ? [o.yaw+.41,.62] :
      key==='crystalCluster' ? [o.yaw+Math.PI+.26,.23] :
      key==='magmaBubble' ? [2.91,.23] :
      key==='lavaPlate' ? [o.yaw+.29,.72] :
      key==='fountain' ? [o.yaw+Math.PI-.42,.27] :
      key==='iron' ? [o.yaw+Math.PI+.43,.35] :
      key==='pumice' ? [o.yaw-.69,.58] :
      key==='lavaDome' ? [o.yaw+.07,.36] :
      key==='lavaArch' ? [o.yaw-.33,.15] : views[key] ?? [.72,.32]
    camera.position.set(-Math.sin(yaw),Math.tan(pitch),-Math.cos(yaw)).setLength(16)
    camera.lookAt(0,0,0)
    camera.updateMatrixWorld()
    const bounds = new T.Box3()
    for (const mesh of scene.children) {
      if (!mesh.count) continue
      // The game uses alpha to store emissive intensity during post-processing.
      // In the atlas only the clear background should be transparent.
      mesh.material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace(/}\s*$/, 'gl_FragColor.a=1.;}')
      }
      const vertices = mesh.geometry.attributes.position
      for (let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,matrix)
        matrix.premultiply(camera.matrixWorldInverse)
        for (let k=0;k<vertices.count;k++)
          bounds.expandByPoint(position.fromBufferAttribute(vertices,k).applyMatrix4(matrix))
      }
    }
    const span = bounds.getSize(new T.Vector3())
    const scale = 5/Math.max(span.x,span.y)
    if (!Number.isFinite(scale)) throw Error('Invalid bounds for ' + key)
    scene.scale.setScalar(scale)
    scene.position.copy(bounds.getCenter(position)).applyMatrix4(camera.matrixWorld).multiplyScalar(-scale)
    camera.zoom = .36
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
    return renderer.domElement
  }
  keys.forEach((key,i) => {
    const x = i%columns*size, y = Math.floor(i/columns)*size
    ctx.save()
    ctx.beginPath()
    ctx.rect(x,y,size,size)
    ctx.clip()
    // Bake the backdrop with the shadows to avoid a separate alpha channel.
    const sky = ctx.createLinearGradient(x+size*.16,y-.09*size,x+size*.84,y+size*1.09)
    const pale = ['turbine','airliner','iceberg','icicle','floe','iceRock'].includes(key)
    sky.addColorStop(0,isPlanet(key)?'#01030b':pale ? '#42658c' : '#bfd3dd')
    sky.addColorStop(1,isPlanet(key)?'#102139':'#7195ac')
    ctx.fillStyle = sky
    ctx.fillRect(x,y,size,size)
    ctx.shadowColor = 'rgba(12,28,45,.45)'
    ctx.shadowBlur = 3
    ctx.shadowOffsetY = 3
    if (legacy[key]) {
      const [back,front] = legacy[key]
      ctx.drawImage(thumbnail(back),x,y,size*.7,size*.7)
      ctx.drawImage(thumbnail(front),x+size*.28,y+size*.28,size*.72,size*.72)
    } else ctx.drawImage(thumbnail(key),x,y,size,size)
    ctx.restore()
  })
  return atlas.toDataURL('image/webp',.92)
}
