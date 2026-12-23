import { Box3, Matrix4, Triangle, Vector3 } from 'three'

// Sweep in the direction of travel, against the visible facets only.
// The flared roof tips and the gaps below each corbel stay passable.
const box=new Box3(new Vector3(-.3,0,-.3),new Vector3(.3,1.8,.3))
const view=new Matrix4(),face=new Triangle(),origin=new Vector3(),closest=new Vector3()
export function fixtureContact(o,p,dx,dz,parts,geometry,radial=false){
  let best=radial?Infinity:null
  const x=(p.x-o.x)*o.front,z=(p.z-o.z)*o.front,y=p.y-o.y
  const ds=Math.hypot(dx,dz)
  if(o.hit||!radial&&(!ds||y>=o.h||Math.abs(x)>o.w/2+.3+Math.abs(dx)||
    Math.abs(z)>o.d/2+.3+Math.abs(dz)))return best
  const u=radial?0:dx*o.front/ds,v=radial?1:dz*o.front/ds
  for(const a of parts){
    if(o.stripped&a.group)continue
    const gap=Math.max(a.x0-x,x-a.x1,a.z0-z,z-a.z1)
    if(radial?gap>=best:y+1.8<=a.y0||y>=a.y1||gap>ds+.3)continue
    // A rewind may leave the runner inside a column. Allow an exit.
    if(!radial&&y<=a.y1&&x>=a.x0&&x<=a.x1&&z>=a.z0&&z<=a.z1&&
      a.solid)continue
    const X=a.x-x,Z=a.z-z
    view.set(v,0,-u,X*v-Z*u,0,1,0,a.y-y,u,0,v,X*u+Z*v,0,0,0,1)
    const pos=geometry[a.type].attributes.position
    for(let i=0;i<pos.count;i+=3){
      face.a.fromBufferAttribute(pos,i).applyMatrix4(view)
      face.b.fromBufferAttribute(pos,i+1).applyMatrix4(view)
      face.c.fromBufferAttribute(pos,i+2).applyMatrix4(view)
      if(radial){
        face.closestPointToPoint(origin,closest)
        best=Math.min(best,closest.length())
        continue
      }
      let low=0,high=best?.distance??ds
      box.max.z=.3+high
      if(!box.intersectsTriangle(face))continue
      box.max.z=.3
      if(box.intersectsTriangle(face))continue
      while(high-low>.0002){
        const mid=(low+high)*.5
        box.max.z=.3+mid
        if(box.intersectsTriangle(face))high=mid
        else low=mid
      }
      best={distance:high,group:a.group,kind:a.type,axis:Math.abs(dx)>Math.abs(dz)?'x':'z'}
    }
  }
  return best
}
