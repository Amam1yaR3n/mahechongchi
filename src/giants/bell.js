import { LatheGeometry, Vector2, Float32BufferAttribute } from 'three'
import { joint, link } from './shape.js'
const jade=0x387263,gold=0xe3ab4c,shade=0x173e40
// Return up the inside of the skirt so the mouth stays hollow during a flip.
const profile=[[0,5],[2.48,4.9],[3.53,3.95],[3.9,1],[4.19,-2],[5.29,-4.6],[5.32,-5.05],
  [4.73,-5.05],[3.64,-2],[3.32,1],[3,3.42],[2.17,4.15],[0,4.19]]
function spin(points) {
  const g=new LatheGeometry(points.map(([x,y])=>new Vector2(x,y)).reverse(),16).toNonIndexed()
  g.computeVertexNormals()
  g.setAttribute('under',new Float32BufferAttribute(new Float32Array(g.attributes.position.count),1))
  return g
}
export const bronze=spin(profile)
export const lip=spin([[.91,.5],[1,.5],[1,-.5],[.91,-.5],[.91,.5]])
export const bell={
  type:'bell',radius:9,center:5.12,lift:1.26,
  pose(o,t,a) {
    return {pitch:a.turn+.46*a.lift,roll:.68*a.swing}
  },
  draw(b,o,t,a) {
    b.put('bronze',0,0,0,1,1,1,jade)
    for(const [y,r] of [[-4.55,5.35],[-3.96,5.12],[-1.7,4.27],[2.68,3.83],[3.33,3.72]]) {
      b.put('lip',0,y,0,r+.12,.24,r+.12,gold)
    }
    for(let i=0;i<12;i++) {
      const k=i*Math.PI/6
      b.put('stone',4*Math.sin(k),.31,4*Math.cos(k),1.16,1.12,.66,gold,k)
    }
    for(const s of [-1,1]) link(b,[s*1.62,4.51,0],[s*.94,6.96,0],1.25,shade)
    b.put('box',0,6.96,0,2.59,.84,1.05,gold)
    joint(b,0,4,0,0,.38*a.lift,.16*Math.sin(t*2)+a.swing*.34,()=>{
      b.put('flue',0,-3.75,0,.48,7.5,.48,shade)
      b.put('stone',0,-7.64,0,2.48,2.29,2.48,gold)
    })
  },
}
