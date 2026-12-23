import { horseAccent } from './courser-model.js'
import { bearReach } from './cave-bear.js'
import { stagReach } from './giant-deer.js'
import { directKmh, speedKmh } from './impact-speed.js'
import { Box3, Triangle, Matrix4, Euler, Vector3, IcosahedronGeometry, CylinderGeometry } from 'three'
import { drawAnimal, animalGeometry } from './animal-model.js'
import { launchAnimal } from './wildlife.js'

// Put the geometry in a frame whose forward axis is the actual step.
// Use the model's own transforms so a diving back doesn't block the surface.
const box = new Box3(),
  face = new Triangle(),
  view = new Matrix4(),
  local = new Matrix4()
const angles = new Euler(),
  scale = new Vector3()
const parts = {
  ...animalGeometry,
  stone: new IcosahedronGeometry(0.58),
  peak: new CylinderGeometry(0.12, 0.63, 1, 7).toNonIndexed(),
}
export function swimmerHit(o, p, dx, dz, ds) {
  if (o.hit || o.flight || Math.hypot(p.x - o.x, p.z - o.z) > 13 * o.size + ds || p.y > o.y + 8 * o.size) return false
  return animalSweep(o,p,dx,dz,ds,false)!==null
}

// Empty spaces can open up between two tines or under a rising forepaw.
const sweepRadius={horse:2.25,giantDeer:stagReach,woollyRhino:5,saberCat:3,caveBear:bearReach}
export function landAnimalHit(o,p,dx,dz,ds,detail) {
  const reach=sweepRadius[o.type]??3
  if (o.hit || o.flight || Math.hypot(p.x-o.x,p.z-o.z)>reach*o.size+.43+ds || p.y>o.y+o.h) return null
  return animalSweep(o,p,dx,dz,ds,true,false,detail)
}

const accents={
  rhinoHorns:'rhinoHorn',deerRack:'deerRack',deerTine:'deerTine',
  bearPaw:'bearPaw',bearFace:'bearMuzzle',bearJaw:'bearMuzzle',
}
function contactPart(detail,type,vertex,horseParent){
  detail.part=parts[type].userData.contactParts?.[vertex]??type
  detail.accent=horseParent?horseAccent(type,horseParent):accents[detail.part]??null
}

// A ground pulse reaches the feet before elevated antlers or paws.
// Ignore the corners of the turning envelope, even at point-blank range.
const origin=new Vector3(),closest=new Vector3()
export function landAnimalDistance(o,p,front) {
  if(Math.hypot(o.x-p.x,o.z-p.z)>front+sweepRadius[o.type]*o.size)return Infinity
  return animalSweep(o,p,0,1,0,true,true)
}

function animalSweep(o,p,dx,dz,ds,nearest,radial=false,detail) {
  box.min.set(-0.3, 0, -0.3)
  box.max.set(0.3, 1.7, ds + 0.3)
  view.set(dz, 0, -dx, dx * p.z - dz * p.x, 0, 1, 0, -p.y, dx, 0, dz, -dx * p.x - dz * p.z, 0, 0, 0, 1)
  let found = radial ? Infinity : null
  drawAnimal(
    {
      put(type, x, y, z, w, h, d, color, yaw = 0, rx = 0, rz = 0) {
        if (found===0 || !this.transform || !parts[type]) return
        local
          .makeRotationFromEuler(angles.set(rx, yaw, rz, 'YXZ'))
          .scale(scale.set(w, h, d))
          .setPosition(x, y, z)
        local.premultiply(this.transform).premultiply(view)
        if (!nearest && box.containsPoint(scale.setFromMatrixPosition(local))) {
          found = 0
          return
        }
        const data = parts[type].attributes.position
        for (let i = 0; i < data.count; i += 3) {
          face.a.fromBufferAttribute(data, i).applyMatrix4(local)
          face.b.fromBufferAttribute(data, i + 1).applyMatrix4(local)
          face.c.fromBufferAttribute(data, i + 2).applyMatrix4(local)
          if (radial) {
            face.closestPointToPoint(origin,closest)
            found=Math.min(found,closest.length())
            continue
          }
          if (!box.intersectsTriangle(face)) continue
          if (!nearest) {found=0;return}
          box.max.z=.3
          if (box.intersectsTriangle(face)) {
            if(detail)contactPart(detail,type,i,o.type==='horse'?this.transform:null)
            found=0
            return
          }
          let low=0,high=found??ds
          while(high-low>.0005){
            const mid=(low+high)*.5
            box.max.z=.3+mid
            if(box.intersectsTriangle(face))high=mid
            else low=mid
          }
          if(detail && (found===null || high<found))contactPart(detail,type,i,o.type==='horse'?this.transform:null)
          found=high
          box.max.z=high+.3
        }
      },
    },
    o,
    true,
  )
  return found
}
export function meetSwimmers(world, p, dx, dz, ds, reduced, onSound) {
  const kmh = speedKmh(p)
  for (const tile of world.tiles.values()) {
    if (!tile.swimmers || tile.age !== 4) continue
    for (const o of tile.swimmers) {
      if (world.pressure.time < o.restUntil || kmh < directKmh(o) || !swimmerHit(o, p, dx, dz, ds)) continue
      launchAnimal(world.pressure, world, o, p, dx, dz, true, reduced, undefined, onSound)
    }
  }
}
