import { elevation, shoreDistance } from './terrain.js'

// Check the ice overhang as well as the footprint of its base.
export function snowClearing(tile,x,z,s,margin){
  if(shoreDistance(tile.grid,x,z)>-margin)return false
  if(tile.peaks?.some(({hit,bounds:{min,max}})=>!hit &&
    x>min.x-margin && x<max.x+margin && z>min.z-margin && z<max.z+margin))return false
  if(tile.objects.some(a=>!a.hit && Math.hypot(a.x-x,a.z-z)<margin+.65*a.w))return false
  const y=elevation(tile.land,x,z)
  for(const side of [-1,1]){
    if(Math.abs(elevation(tile.land,x+side*2*s,z)-y)>.35*s ||
       Math.abs(elevation(tile.land,x,z+side*2*s)-y)>.35*s)return false
  }
  return true
}
// Choose the longest clear landing arc, including the brief slide
// after contact. An ice buttress can overhang its base by several metres.
export function snowLanding(world,o,f,margin){
  const span=2*f.vy/f.gravity+.028
  let best=0,X=0,Z=0
  for(const turn of [0,.39,-.39,.78,-.78]){
    const c=Math.cos(turn),sn=Math.sin(turn)
    const vx=f.vx*c-f.vz*sn,vz=f.vz*c+f.vx*sn
    const samples=Math.ceil(Math.hypot(vx,vz)*span/1.2)
    let fraction=0
    for(let j=1;j<=samples;j++){
      const t=span*j/samples,x=o.x+t*vx,z=o.z+t*vz,tile=world.at(x,z)
      if(!tile || !snowClearing(tile,x,z,o.size,margin*o.size) ||
        Math.abs(elevation(tile.land,x,z)-o.y)>.36*o.size)break
      if(!tile.movers.some(a=>a!==o && !a.hit &&
          Math.hypot(a.x-x,a.z-z)<(a.size?4*a.size+3:3.7)))fraction=j/samples
    }
    if(fraction>best){best=fraction;X=vx*best;Z=vz*best}
    if(best===1)break
  }
  f.vx=X
  f.vz=Z
}
