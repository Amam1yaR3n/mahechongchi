import { Box3, BufferGeometry, Float32BufferAttribute, Euler, Matrix4, Vector3 } from 'three'

// Longitudinal stations: [z, half width, top, underside, optional lateral offset].
// Keep the facet normals split, including the seam between back and belly.
export function hull(stations, sides=10, belly=-2) {
  const vertices=[], tint=[]
  const rings=stations.map(([z,w,top,base,x=0])=>Array.from({length:sides},(_,i)=>{
    const a=2*Math.PI*i/sides
    return [x+w*Math.sin(a),(top+base+(top-base)*Math.cos(a))*.5,z]
  }))
  function tri(a,b,c,v=0) {
    vertices.push(...a,...b,...c)
    tint.push(v,v,v)
  }
  for(let i=0;i<sides;i++) {
    const j=(i+1)%sides
    const light=+(Math.cos(2*Math.PI*(i+.5)/sides)<belly)
    for(let k=1;k<rings.length;k++) {
      const a=rings[k-1], b=rings[k]
      tri(a[i],b[i],a[j],light)
      tri(a[j],b[i],b[j],light)
    }
    if(i>0 && j) {
      tri(rings[0][0],rings[0][i],rings[0][j])
      const end=rings.at(-1)
      tri(end[0],end[j],end[i])
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(vertices,3))
  g.setAttribute('under',new Float32BufferAttribute(tint,1))
  // Bound adjacent stations separately. An empty corner over a bow or
  // beside a narrow tail should not count as part of the widest rib.
  g.userData.sections=rings.slice(1).map((ring,i)=>{
    const section=new Box3(), point=new Vector3()
    for(const v of [...rings[i],...ring]) section.expandByPoint(point.fromArray(v))
    return section
  })
  g.computeVertexNormals()
  return g
}

const euler=new Euler(), scale=new Vector3()
export function frame(x,y,z,yaw=0,pitch=0,roll=0,size=1) {
  return new Matrix4().makeRotationFromEuler(euler.set(pitch,yaw,roll,'YXZ'))
    .scale(scale.setScalar(size)).setPosition(x,y,z)
}
export function joint(b,x,y,z,yaw,pitch,roll,draw) {
  const parent=b.transform
  b.transform=frame(x,y,z,yaw,pitch,roll).premultiply(parent)
  draw()
  b.transform=parent
}
export function link(b,a,end,w,color,type='limb',depth=w) {
  const [x,y,z]=a, [X,Y,Z]=end, dx=X-x,dy=Y-y,dz=Z-z
  b.put(type,(x+X)*.5,(y+Y)*.5,(z+Z)*.5,w,Math.hypot(dx,dy,dz)+.09*w,depth,color,
    Math.atan2(dx,dz),Math.atan2(Math.hypot(dx,dz),dy))
}
