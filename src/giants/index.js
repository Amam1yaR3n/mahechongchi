import { rex, skull } from './rex.js'
import { meteor } from './meteor.js'
import { triceratops } from './triceratops.js'
import { marine, mosasaur } from './mosasaur.js'
import { ankylosaur } from './ankylosaur.js'
import { dragonboat, prow } from './dragonboat.js'
import { statue } from './statue.js'
import { bell, lip, bronze } from './bell.js'
import { airship, hoop, envelope } from './airship.js'
import { train } from './train.js'
import { cargoShape, freighter } from './freighter.js'
import { wheel } from './wheel.js'
import { airframe, airliner } from './airliner.js'
import { banyan } from './banyan.js'
import { elephant } from './elephant.js'
import { octopus } from './octopus.js'
import { whale, whaleShape } from './whale.js'
import { hash } from '../rules.js'
import { shoreDistance, elevation } from '../terrain.js'
export const giantGeometry={...whaleShape,...airframe,...cargoShape,hoop,envelope,lip,bronze,prow,...marine,skull}

function place(tile,model,x,z,yaw=0,size=1,phase=hash(x,z,67)*6) {
  const o={model,type:model.type,tile,x,z,y:elevation(tile.land,x,z),yaw,size,phase,
    radius:model.radius*size,rest:0}
  tile.giants??=[]
  tile.giants.push(o)
  return o
}

function clearing(tile,x,z,r) {
  if(shoreDistance(tile.grid,x,z)>-r) return false
  return !tile.objects.some(o=>(o.type!=='rock'||o.h>1) && Math.hypot(x-o.x,z-o.z)<r+.4*o.w)
}

function herd(tile) {
  const animals=[]
  for(const [u,v,size] of [[0,0,1.35],[-9,11,.86],[9,-12,1.2],[-15,-6,1.14]]) {
    for(let k=0;k<48;k++) {
      const x=tile.x+u+Math.cos(k*2.4)*k*.42,z=tile.z+v+Math.sin(k*2.4)*k*.42
      if(!clearing(tile,x,z,4.1*size) || animals.some(o=>Math.hypot(x-o.x,z-o.z)<5.6*(size+o.size))) continue
      animals.push(place(tile,elephant,x,z,-1.06+.14*animals.length,size))
      break
    }
  }
  if(animals.length<2) tile.giants=[]
}

function forestGiant(tile,model) {
  for(let k=0;k<64;k++) {
    const x=tile.x+Math.cos(k*2.4)*k*.46,z=tile.z+Math.sin(k*2.4)*k*.46
    if(!clearing(tile,x,z,6) || tile.movers.some(o=>Math.hypot(o.x-x,o.z-z)<7+4*o.size)) continue
    return place(tile,model,x,z,1.09,1.15)
  }
}

export function populateGiants(tile) {
  const {age,i,j,x,z,kind,grid}=tile
  if((age===5 || age===6) && kind!=='sea' && (i===0 && j===-2 || hash(i,j,775)<.16))
    place(tile,meteor,x,z,.71)
  if(age===4 && kind==='sea') {
    // Prefer unoccupied water. Leave room for a neighbouring plesiosaur to swim.
    const swimmer=tile.movers[0]
    if(i===0 && j===-10 || hash(i,j,77)<(swimmer ? .28 : .5)) {
      const Z=swimmer ? z+(swimmer.z>z?-17:17) : z
      if(shoreDistance(grid,x,Z)>20) place(tile,mosasaur,x,Z,1.44)
    }
  }
  if(age===4 && kind==='beach') {
    if(j===-8 && i===0) forestGiant(tile,rex)
    else if(j===-8 && i===1) forestGiant(tile,triceratops)
    else if(j===-8 && i===-1) forestGiant(tile,ankylosaur)
    else if(hash(i,j,91)<.19) forestGiant(tile,rex)
  }
  if(age===4 && (kind==='forest' || kind==='plain') && !tile.land?.ridge) {
    const clearing=i===0 && Math.abs(j)<4 ? Math.abs(j) : Math.floor(hash(i,j,623)/.13)
    if(clearing===1) forestGiant(tile,ankylosaur)
    if(clearing===2) forestGiant(tile,triceratops)
    if(clearing===3) forestGiant(tile,rex)
  }
  if(age===2 && (kind==='beach' || kind==='desert') && (i===0 && j===-8 || hash(i,j,429)<.34))
    place(tile,statue,x,z,.46)
  if(age===2 && kind==='city' && (i || j)) {
    if(i===0 && j===-2 || hash(i,j,348)<.13) place(tile,bell,x,z,.37)
    else if(Math.hypot(i,j)>5 && hash(i,j,446)<.035) place(tile,statue,x,z,.46)
  }
  if(age===1 && (kind==='beach' || kind==='desert') && (i===0 && j===-8 || hash(i,j,355)<.17))
    place(tile,airship,x,z,1.12)
  if(age===1 && kind==='city' && (i || j) && (i===0 && j===-2 || hash(i,j,38)<.097)) place(tile,train,x,z,Math.PI/2)
  if(age<=2 && (kind==='plain' || kind==='forest' && !tile.land?.ridge) &&
    (i===0 && Math.abs(j)===4 || hash(i,j,113)<.31)) herd(tile)
  if(age<=2 && kind==='forest' && !tile.giants?.length && (hash(i,j,143)<.39 || i===0 && j===-5)) {
    for(let k=0;k<72;k++) {
      const X=x+k*.42*Math.cos(k*2.4), Z=z+k*.42*Math.sin(k*2.4)
      if(!clearing(tile,X,Z,6)) continue
      place(tile,banyan,X,Z,.34)
      break
    }
  }
  if(age===0 && kind==='beach' && (i===0 && j===-8 || (i!==1 || j!==-8) && hash(i,j,125)<.13))
    place(tile,airliner,x,z,1.32)
  // A wheel facing the avenue fits the pedestrian plaza between two blocks.
  // Its supports stand outside the north/south traffic lanes.
  if(!age && kind==='city' && Math.hypot(i,j)>4 && hash(i,j,47)<.075)
    place(tile,wheel,x+27,z,0)
  if(!age && !tile.giants?.length && (kind==='beach' || kind==='plain') &&
    (i===1 && j===-8 || hash(i,j,81)<.19)) place(tile,wheel,x,z,-.69)
  if(kind==='sea' && age<=2) {
    const slot=(Math.abs(j)+3*Math.abs(i))%5
    const openSea = shoreDistance(grid,x,z)>18
    const flyover = age<2 && slot>=2 && openSea && !tile.boat &&
      !tile.landmarks.length && hash(i,j,932)<.82
    if((slot===2 || slot===3) && !tile.boat && openSea && !(slot===3 && flyover)) {
      if(age===2) place(tile,dragonboat,x,z,1.39)
      if(!age) place(tile,freighter,x,z,1.39)
    }
    // Use empty ocean lanes for low flyovers.
    // Avoid rotor discs, masts and factory stacks along the flight path.
    if(flyover && !tile.giants?.length)
      place(tile,age===0 ? airliner : airship,x,z,age===0 ? 1.32 : 1.12)
    if(slot===1 && shoreDistance(grid,x,z)>16) place(tile,octopus,x,z+(tile.boat?-17:0),.32)
    if(slot===0 && shoreDistance(grid,x,z)>21)
      place(tile,whale,x,z+(tile.boat?14:0),1.44)
  }
  if(age<2 && kind==='plain' && !tile.giants?.length && !tile.landmarks.length &&
    hash(i,j,933)<.55) place(tile,age===0 ? airliner : airship,x,z,age===0 ? 1.32 : 1.12)
}
