import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three'

// Three banks of one ice sheet. Trace each fracture in both directions so
// that it can open without creating an invisible, continuous floor.
const north=[-1.18,-5.16],south=[-1.96,4.76],east=[6.83,.91]
const a=[-.48,-2.71],b=[-.79,-2.12],joint=[.26,-.56],c=[-.76,1.05],d=[-.63,1.76]
const e=[2.82,.24],f=[3.61,.06]
const west=[south,[-4.85,3.92],[-6.61,2.39],[-7.03,.24],[-6.14,-.57],[-6.49,-2.29],
  [-5.23,-3.99],[-3.67,-4.81],north,a,b,joint,c,d]
const far=[north,[1.29,-5.46],[3.87,-4.79],[4.07,-3.53],[5.66,-3.18],[6.92,-1.58],east,f,e,joint,b,a]
const near=[joint,e,f,east,[6.04,2.18],[4.76,4.36],[1.26,5.1],[-.52,5.15],south,d,c]
const perimeter=[...west.slice(0,8),...far.slice(0,6),...near.slice(3,8)]
const shared=new Set([north,south,east,a,b,joint,c,d,e,f])
const snow=[.94,.987,1],sky=[.69,.87,.97],blue=[.15,.65,.91],deep=[.055,.29,.56]
const pool=[.063,.699,.84],edge=[.39,.929,.975]
export const floeGeometry={},floeShapes={}

function bank(name,outline,u,v,h,pond=false){
  const vertices=[],tints=[],faces=[],base=[],crown=[],pondFaces=new Set()
  function face(p,q,r,tone,light=1){
    const vs=[p,q,r]
    for(let j=0;j<3;j++){
      vertices.push(...vs[j])
      const color=Array.isArray(tone[0])?tone[j]:tone
      for(const channel of color)tints.push(channel*light)
    }
  }
  const rings=outline.map((p,i)=>{
    const [x,z]=p,t=Math.sin(3.43*i+v),k=shared.has(p)
    const at=(r,y)=>new Vector3(u+(x-u)*r,y,v+(z-v)*r)
    const top=h+.099*t+.077*Math.cos(i*1.58)
    const row=[
      at(k?.996:.887,-.52+.076*t),
      at(1,.065+.042*t),
      at(k?1:.95+.04*t,k?.49:top-.285),
      at(k?.983:.91+.042*t,k?.63:top-.116),
      at(k?.951:.801+.063*t,top),
    ]
    if(pond){
      // A shallow, wind-scoured melt pond. Each successive bank follows
      // the same rays, with different widths along the windward shore.
      const radius=.4+.064*Math.sin(i*.91)+.052*t
      row.push(at(radius+.111,h+.012),at(radius+.06,h-.038),at(radius,h-.122),at(radius*.7,h-.129))
    }
    base.push(row[0])
    crown.push(row[3])
    return row
  })
  const foot=new Vector3(u,-.54,v),centre=new Vector3(u,h+(pond?-.129:.029),v)
  base.push(foot)
  for(let i=0;i<rings.length;i++){
    const r=rings[i],s=rings[(i+1)%rings.length]
    const frost=.966+.033*Math.cos(i*3+v)
    const split=shared.has(outline[i]) && shared.has(outline[(i+1)%rings.length])
    const colors=[deep,[deep,[.24,.66,.86]],split?[deep,sky]:[[.43,.8,.97],[.75,.93,.99]],split?[blue,snow]:[sky,snow],
      snow,[snow,sky],[sky,edge],[edge,pool]]
    face(foot,r[0],s[0],deep,.74)
    for(let j=0;j<r.length-1;j++){
      const tone=colors[j],pair=tone.length===2
      const lo=pair?tone[0]:tone,hi=pair?tone[1]:tone
      face(r[j],r[j+1],s[j],[lo,hi,lo],frost)
      face(s[j],r[j+1],s[j+1],[lo,hi,hi],Math.min(1,frost+.024))
      if(pond && j===r.length-2)pondFaces.add(faces.length).add(faces.length+1)
      if(j>=2)faces.push([r[j],r[j+1],s[j]],[s[j],r[j+1],s[j+1]])
    }
    if(pond){
      face(centre,s.at(-1),r.at(-1),pool)
      pondFaces.add(faces.length)
      faces.push([centre,s.at(-1),r.at(-1)])
    }
  }
  if(!pond){
    const top=rings.map(row=>row.at(-1))
    for(const indices of ShapeUtils.triangulateShape(top.map(p=>new Vector2(p.x,p.z)),[])){
      const tri=indices.reverse().map(i=>top[i])
      face(...tri,snow,.972+.026*Math.sin(v+3*indices[2]))
      faces.push(tri)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(vertices,3))
  g.setAttribute('deposit',new Float32BufferAttribute(tints,3))
  g.computeVertexNormals()
  floeGeometry[name]=g
  floeShapes[name]={faces,base,crown,pondFaces,pivot:new Vector3(u,.11,v)}
}
bank('floePond',west,-3.45,-.08,.86,true)
bank('floeBack',far,2.85,-2.42,.72)
bank('floeBow',near,2.61,2.56,.91)

// The dark lead stays level with the surrounding pack when the floe tilts.
// A broken rim of lighter ice catches the light on the outside of the gap.
const positions=[],tints=[]
for(let i=0;i<perimeter.length;i++){
  const ring=j=>{
    const [x,z]=perimeter[j],t=.5+.5*Math.sin(j*5.2)
    return [.82,1.052+t*.115,1.068+t*.122,1.15+t*.18].map(k=>[x*k,0,z*k])
  }
  const r=ring(i),s=ring((i+1)%perimeter.length)
  const palette=[[.028,.23,.4],[.043,.4,.57],[.4,.86,.96],[.3,.65,.83]]
  for(let j=0;j<3;j++){
    for(const [row,k] of [[r,j],[s,j],[r,j+1],[r,j+1],[s,j],[s,j+1]]){
      positions.push(...row[k])
      tints.push(...palette[k],k===3?0:k===2?.45:.84)
    }
  }
}
export const iceLead=new BufferGeometry()
iceLead.setAttribute('position',new Float32BufferAttribute(positions,3))
iceLead.setAttribute('brink',new Float32BufferAttribute(tints,4))
iceLead.computeVertexNormals()

// Loose flakes sit in the lead. They are only a few centimetres thick.
const chips=[],color=[]
for(const [j,t,r] of [[0,.29,.23],[0,.53,.094],[3,.4,.19],[6,.84,.16],[9,.34,.22],[11,.44,.13],
  [12,.31,.25],[12,.62,.114],[13,.72,.25],[15,.58,.136],[16,.25,.114],[16,.71,.28],[17,.16,.19]]){
  const [x,z]=perimeter[j],[X,Z]=perimeter[(j+1)%perimeter.length]
  const u=x+t*(X-x),v=z+t*(Z-z)
  const k=1.03+r*.14+.055*((1-t)*Math.sin(j*5.2)+t*Math.sin((j+1)*5.2)+1)
  const a=Math.atan2(Z-z,X-x),c=Math.cos(a),s=Math.sin(a)
  const ring=(h,y)=>[[-1.34,-.21],[-.71,-.96],[.91,-.66],[1.63,.32],[.55,.91],[-.97,.74]].map(([x,z])=>
    [u*k+(x*c-z*s)*h*r,y,v*k+(x*s+z*c)*h*r])
  const base=ring(1,-.042),top=ring(.76,.06+.29*r)
  for(let i=0;i<6;i++){
    const l=(i+1)%6
    chips.push(...base[i],...top[i],...base[l],...base[l],...top[i],...top[l])
    color.push(...blue,...sky,...blue,...blue,...sky,...sky)
    if(i>0 && l!==0){
      chips.push(...top[0],...top[l],...top[i])
      color.push(...sky,...snow,...snow)
    }
  }
}
export const floeFlakes=new BufferGeometry()
floeFlakes.setAttribute('position',new Float32BufferAttribute(chips,3))
floeFlakes.setAttribute('deposit',new Float32BufferAttribute(color,3))
floeFlakes.computeVertexNormals()

// The last split exposes fresh blue edges on a handful of tumbling plates.
const slab=[],ice=[]
const plan=[[-.54,-.17],[-.27,-.48],[.41,-.34],[.49,.08],[.03,.51],[-.35,.44]]
const rim=(k,y)=>plan.map(([x,z])=>[k*x,y,k*z])
const underside=rim(.83,-.5),side=rim(1,.23),cap=rim(.84,.5)
for(let i=0;i<6;i++){
  const j=(i+1)%6
  for(const [r,s,lo,hi] of [[underside,side,deep,blue],[side,cap,edge,snow]]){
    slab.push(...r[i],...s[i],...r[j],...r[j],...s[i],...s[j])
    ice.push(...lo,...hi,...lo,...lo,...hi,...hi)
  }
  if(i && j){
    slab.push(...cap[0],...cap[j],...cap[i],...underside[0],...underside[i],...underside[j])
    ice.push(...snow,...snow,...snow,...deep,...blue,...blue)
  }
}
export const floeShard=new BufferGeometry()
floeShard.setAttribute('position',new Float32BufferAttribute(slab,3))
floeShard.setAttribute('deposit',new Float32BufferAttribute(ice,3))
floeShard.computeVertexNormals()
