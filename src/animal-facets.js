import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { mix } from './rules.js'

// Build each rigid, multicolour section once. Contact and rendering
// use the same unindexed triangles, including markings and horns.
export function section(paint){
  const xyz=[],pelt=[]
  let contactParts
  function tri(a,b,c,color,part){
    // A single mesh can have thinner extensions with their own contact sound.
    if(part)(contactParts??={})[xyz.length/3]=part
    xyz.push(...a,...b,...c)
    for(let i=0;i<3;i++)pelt.push((color>>16)/255,((color>>8)&255)/255,(color&255)/255)
  }
  function hull(color,vertices){
    const g=new ConvexGeometry(vertices.map(v=>new Vector3(...v)))
    const pos=g.attributes.position
    for(let i=0;i<pos.count;i+=3){
      const v=j=>new Vector3().fromBufferAttribute(pos,i+j).toArray()
      tri(v(0),v(1),v(2),color)
    }
    g.dispose()
  }
  function loft(rows,shade){
    const n=10
    const rings=rows.map(([z,w,top,bottom])=>Array.from({length:n},(_,i)=>{
      const a=i*Math.PI*2/n
      return [w*Math.sin(a),mix(bottom,top,.5+.5*Math.cos(a)),z]
    }))
    for(let i=0;i<n;i++){
      const j=(i+1)%n,side=Math.min(i,n-1-i)
      for(let k=1;k<rows.length;k++){
        const a=rings[k-1],b=rings[k]
        tri(a[i],b[i],a[j],shade(side,k,i<5))
        tri(a[j],b[i],b[j],shade(side,k,i>=5))
      }
      for(const k of [0,rows.length-1]){
        const [z,,top,bottom]=rows[k],a=rings[k]
        tri(a[k?j:i],a[k?i:j],[0,(top+bottom)*.5,z],shade(side,k,false))
      }
    }
  }
  paint(loft,hull,tri)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('pelt',new Float32BufferAttribute(pelt,3))
  if(contactParts)g.userData.contactParts=contactParts
  g.computeVertexNormals()
  return g
}
