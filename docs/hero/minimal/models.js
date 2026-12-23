import * as T from 'three'
import { makeRunner } from '../runner-v1.js'

// Keep the original skeleton and running cycle. Replace just the rigid surfaces.
const ink = 0x181e38, red = 0xff321c, milk = 0xfff9e8, gold = 0xffed95
const groups = obj => obj.children.filter(o => o.isGroup)
function variant(parent, white) {
  const runner = makeRunner(parent)
  const [hips] = groups(runner.rig)
  const [body, left, right] = groups(hips)
  const [head, leftArm, rightArm] = groups(body)
  let material
  const old = []
  runner.rig.traverse(o => { if (o.isMesh) old.push(o) })
  for (const mesh of old) {
    material = mesh.material
    mesh.removeFromParent()
    mesh.geometry.dispose()
  }
  head.clear()
  // Keep a flat warm accent even as the rest of the runner turns cyan.
  const orig = material.onBeforeCompile
  material.customProgramCacheKey = () => 'flat-runner'
  material.onBeforeCompile = shader => {
    orig(shader)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `if(vColor.r>.88 && vColor.g<.12) gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.,.18,.21),.87*energy);
      #include <dithering_fragment>`
    )
  }
  const parts = new Map()
  function tri(bone, color, a, b, c) {
    if (!parts.has(bone)) parts.set(bone, {p:[], c:[]})
    const shape = parts.get(bone)
    shape.p.push(...a,...b,...c)
    const rgb = new T.Color(color).toArray()
    shape.c.push(...rgb,...rgb,...rgb)
  }
  // Each profile is built from a few flat rings, with no bevels or textures.
  function solid(bone, paint, rows, n=6) {
    let last
    rows.forEach(([y,w,d,z=0,x=0], j) => {
      const row = Array.from({length:n}, (_,i) => {
        const a=(i+.5)*Math.PI*2/n
        return [x+w*Math.sin(a),y,z+d*Math.cos(a)]
      })
      const color = Array.isArray(paint) ? paint[Math.max(0,j-1)] : paint
      if (last) for(let i=0;i<n;i++) {
        const k=(i+1)%n
        tri(bone,color,last[i],last[k],row[k])
        tri(bone,color,last[i],row[k],row[i])
      }
      for(let i=1;i<n-1;i++) {
        if(!j) tri(bone,color,row[0],row[i+1],row[i])
        if(j===rows.length-1) tri(bone,color,row[0],row[i],row[i+1])
      }
      last=row
    })
  }
  const suit = white ? milk : red, legs = white ? milk : ink
  solid(hips,legs,[[-.112,.168,.114],[.06,.197,.151],[.116,.168,.135]])
  solid(body,suit,[[.043,.172,.131],[.176,.169,.129],[.465,.301,.17],[.532,.302,.146],[.598,.116,.102]])
  if (!white) {
    // Same double chevron as the game's "按住奔跑" prompt.
    const point = (x,y) => [x,y,.156+(y-.465)*.095]
    for (const y of [.286,.378]) for (const s of [-1,1]) {
      const a=point(0,y+.081), b=point(.108*s,y+.016), c=point(.108*s,y-.039), d=point(0,y+.026)
      tri(body,gold,a,b,c)
      tri(body,gold,a,c,d)
    }
  }
  solid(body,white ? milk : 0xbc6844,[[.55,.082,.082],[.714,.081,.081]])
  solid(head,white ? milk : 0xc87c58,[[.012,.081,.093,-.031],[.102,.146,.146,-.008],[.24,.141,.14],[.297,.085,.094,.007]],8)
  if (!white) {
    solid(head,0x1e182a,[[.072,.103,.097,.05],[.163,.163,.17],[.26,.172,.179,.012],[.32,.109,.12,.052]],8)
    for(const s of [-1,0,1]) solid(head,0x1e182a,[
      [.218,.082,.119,.024,s*.081],[.296,.075,.10,.049,s*.084],
      [.36+s*.014,.004,.004,.152,s*.082+.061]
    ],4)
  }
  const scarf = white ? red : 0xffbd24
  solid(body,scarf,[[.544,.118,.13],[.599,.167,.154],[.647,.135,.139]],8)
  for(const [thigh, arm] of [[left,leftArm],[right,rightArm]]) {
    const [calf]=groups(thigh),[foot]=groups(calf),[elbow]=groups(arm)
    arm.position.x = Math.sign(arm.position.x)*.268
    solid(thigh,legs,[[-.483,.068,.073],[-.151,.118,.128],[.022,.106,.113]])
    solid(calf,[white?milk:red,legs,legs],[[-.46,.056,.06],[-.22,.081,.09,.019],[-.119,.089,.099,.019],[.029,.068,.071]])
    solid(foot,white?milk:red,[[-.1,.086,.173,-.079],[-.023,.081,.16,-.069],[.065,.058,.074,.005]])
    solid(arm,suit,[[-.321,.052,.052],[-.082,.102,.101],[.016,.114,.108],[.068,.067,.072]])
    solid(elbow,white?milk:ink,[[-.387,.06,.057],[-.316,.074,.073],[-.271,.054,.057],[-.088,.079,.078],[.015,.068,.07],[.043,.04,.045]])
  }
  for(const [bone, {p,c}] of parts){
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(c,3))
    geo.computeVertexNormals()
    bone.add(new T.Mesh(geo,material))
  }
  // A single strip with five segments. Its tip falls behind the outside arm.
  const strip = new T.PlaneGeometry(1,1,5,1)
  const pos = strip.attributes.position
  const scarfMat = new T.MeshLambertMaterial({color:scarf,side:T.DoubleSide,flatShading:true})
  const tail = new T.Mesh(strip,scarfMat)
  tail.frustumCulled=false
  body.add(tail)
  let clock=0, blend=0
  const animate=runner.animate, reset=runner.reset
  runner.reset=()=>{ clock=blend=0; reset() }
  runner.animate=(dt,run,v,turn,bump,time)=>{
    const step=animate(dt,run,v,turn,bump,time)
    clock+=dt
    blend+=(+run-blend)*(1-Math.exp(-16*dt))
    const rest=1-blend
    body.rotation.x+=rest*(.17+.37*Math.min(1,v/70))*(1-bump)
    body.rotation.y-=rest*.155
    head.rotation.x=-body.rotation.x*.74
    hips.position.y-=.021*rest
    for(const limb of [left,right]) {
      const side=Math.sign(limb.position.x)
      limb.rotation.z+=side*.072*rest
      limb.rotation.x-=side*.136*rest
      const [shin]=groups(limb)
      groups(shin)[0].rotation.x-=rest*.57*(shin.rotation.x+limb.rotation.x)
    }
    for(const arm of [leftArm,rightArm]) arm.rotation.z+=Math.sign(arm.position.x)*.043*rest
    const len=white?.79:.72
    for(let i=0;i<=5;i++){
      const u=i/5
      const x=-.07-len*u*(.92-.38*blend)+.16*turn*u*u
      const y=.603+.066*Math.sin(5.9*u-1.2+clock*(3+blend*6))*u-.052*u+.11*u*blend
      const z=.117+u*len*(.38+.61*blend)
      const h=(white?.083:.057)*(1-.25*u)
      pos.setXYZ(i,x,y+h,z)
      pos.setXYZ(i+6,x+(i===5?.096:0),y-h,z+.018)
    }
    pos.needsUpdate=true
    return step
  }
  return runner
}

export function lineup(scene, shade) {
  const root = new T.Group()
  scene.add(root)
  const models=[makeRunner(root),variant(root,false),variant(root,true)]
  const shadows=[shade.clone(),shade.clone()]
  shade.add(...shadows)
  let choice=1
  function select(i) {
    choice=i
    models.forEach(({rig},j)=>{
      rig.visible=i===3 || i===j
      rig.position.x=i===3?(j-1)*1.65:0
    })
    shadows.forEach((shadow,j)=>{
      shadow.visible=i===3
      shadow.position.x=(j?1:-1)*1.65
    })
    document.querySelectorAll('#looks button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
  }
  document.querySelectorAll('#looks button').forEach((b,j)=>b.onclick=()=>{ select(j); b.blur() })
  addEventListener('keydown',e=>{
    if (!e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[1-4]$/.test(e.code)) select(Number(e.code.at(-1))-1)
  })
  select(choice)
  const energy={value:0}
  return {
    rig:root, energy,
    reset(){ models.forEach(r=>r.reset()) },
    animate(...args){
      const gap=1.65
      const scale=choice===3 ? Math.min(1,innerWidth/innerHeight*1.12) : 1
      root.scale.setScalar(scale)
      shade.scale.setScalar(scale)
      const steps=models.map((r,i)=>{
        r.rig.position.x=choice===3?(i-1)*gap:0
        r.energy.value=energy.value
        return r.animate(...args)
      })
      shadows.forEach((s,j)=>{
        const dx=(j?1:-1)*gap
        s.position.set(Math.cos(root.rotation.y)*dx,0,-Math.sin(root.rotation.y)*dx)
      })
      return steps[0]
    }
  }
}
