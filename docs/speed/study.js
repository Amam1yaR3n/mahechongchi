import { makeWide } from './wide.js'
import * as T from 'three'
import { makeRunner } from '../hero/runner-v1.js'
import { World } from '../../src/world.js'
import { env, makeSky, Batches } from '../../src/graphics.js'
import { Effects } from './legacy.js'
import { pace, clamp } from '../../src/rules.js'
const $ = s => document.querySelector(s)
const canvas = $('canvas')
let renderer
try {
  renderer = new T.WebGLRenderer({canvas, antialias:true})
} catch (e) {
  $('#fail').hidden = false
  throw e
}
const scene = new T.Scene(), camera = new T.PerspectiveCamera(55,1,.062,540)
const sky = makeSky(scene), world = new World(scene), runner = makeRunner(scene)
const original = new T.Group(), fx = new Effects(original,camera)
const sun = new T.DirectionalLight(0xffdab5,2.3), rim = new T.DirectionalLight(0xffbc79,1.25)
sun.position.set(-7,8,-3)
rim.position.set(3,4,2)
scene.add(camera,original,new T.HemisphereLight(0xfff4ff,0xffd8e0,1.5),sun,rim)
const shadows = new T.Group()
scene.add(shadows)
for(const [x,z,w,d,r,a] of [[.65,.5,.3,1.4,.91,.29],[0,.06,.41,.38,0,.41]]){
  const o=new T.Mesh(new T.CircleGeometry(1,16),new T.MeshBasicMaterial({color:0x101124,transparent:true,opacity:a,depthWrite:false}))
  o.rotation.set(-Math.PI/2,r,0,'YXZ')
  o.position.set(x,.035,z)
  o.scale.set(w,d,1)
  shadows.add(o)
}
// Cache one shared run for frame-accurate A/B comparisons, including seeking backwards.
const bones = []
runner.rig.traverse(o=>{if(o.isGroup && o!==runner.rig)bones.push(o)})
function bake(v,game){
  const poses=[]
  for(let i=-60;i<=300;i++){
    runner.animate(1/60,true,v,0,0,game)
    if(i>=0)poses.push(bones.map(b=>[b.position.clone(),b.quaternion.clone()]))
  }
  return poses
}
const clips=[120,360,720].map(t=>({t,v:pace(t).v,poses:bake(pace(t).v,t)}))
const p={x:0,y:0,z:0,age:0,yaw:0,running:true,blocked:false}
const extras = new T.Group()
scene.add(extras)
const road = new Batches(extras)
for(let z=-392;z<=392;z+=8){
  if(Math.abs(z-96*Math.round(z/96))<12)continue
  for(const s of [-1,1]){
    road.put('dark',s*.52,.024,z,.24,.038,.34,0x292a3a)
    road.put('glow',s*.52,.05,z+.11,.148,.041,.085,0xffd281)
    if(z%16===0){
      road.put('dark',s*4.85,.03,z,.27,.045,.45,0x252838)
      road.put('glow',s*4.85,.065,z+.16,.19,.045,.13,0xffedb9)
    }
  }
}
// Broken stretches of aggregate, anchored to the street.
for(let i=0;i<2200;i++){
  const x=Math.sin(79.32*i)*5.2,z=(i*11.321%760)-380
  road.put('ground',x,.003,z,.04+(i%6)*.011,.003,.22+.24*(i%4),[0x43465b,0x303549,0x323548][i%3])
}
road.flush()
const params = {
  time:{value:0},power:{value:0},burst:{value:0},cold:{value:0},focus:{value:new T.Vector2()},
  aspect:{value:1},colorMap:{value:null},depthMap:{value:null},pulseAge:{value:0},lightShot:{value:0}
}
const wake = new T.Group()
extras.add(wake)
for(const side of [-1,1])for(let layer=0;layer<3;layer++){
  const material = new T.ShaderMaterial({
    uniforms:{...params,sideSign:{value:side},layer:{value:layer}},
    transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,
    vertexShader:`
    uniform float sideSign,layer,time,power;
    varying vec2 st;
    void main(){
      st=uv;
      float u=uv.x,v=uv.y*2.-1.,s=sideSign;
      float a=sin(time*12.-u*4.+s*1.6+layer);
      float b=sin(time*18.-u*6.+s*2.);
      vec3 p=vec3(s*(.26+u*(.18+layer*.09)+.04*a),1.39-.12*layer+.055*b-u*(.09+layer*.09),u*3.65-.14);
      p.y+=v*(.075+.21*u)*(1.-layer*.22);
      if(layer>1.5){
        p=vec3(s*(.16+u*.65+.04*b+v*(.16+.23*u)),.062+u*.065,u*3.7+.04);
      }
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
    uniform float power,cold,layer,burst;
    varying vec2 st;
    void main(){
      float d=abs(st.y*2.-1.);
      float strength=smoothstep(0.,.06,st.x)*(1.-smoothstep(.24,1.,st.x));
      float line=exp(-d*d*300.);
      float haze=.36*exp(-d*d*6.);
      vec3 tint=mix(vec3(1.,.31,.035),vec3(.06,.58,1.),cold);
      vec3 c=tint*haze+mix(tint,vec3(1.),.46)*line;
      gl_FragColor=vec4(c,strength*power*(layer==1.?.54:1.)*(1.+.5*burst));
    }`
  })
  wake.add(new T.Mesh(new T.PlaneGeometry(1,1,40,1),material))
}
wake.children.forEach(o=>o.frustumCulled=false)
// In the original renderer the world shader emits display colors directly.
// Preserve that convention when routing Lambert materials through a target.
const rt = new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1)})
params.colorMap.value=rt.texture
params.depthMap.value=rt.depthTexture
runner.rig.traverse(o=>{
  if(o.isMesh)o.material.onBeforeCompile = shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>','gl_FragColor = sRGBTransferOETF(gl_FragColor);')
  }
})
const post=new T.Scene(), flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:params,
  vertexShader:`varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
    varying vec2 st;
    uniform sampler2D colorMap,depthMap;
    uniform vec2 focus;
    uniform float power,burst,aspect,cold,pulseAge,lightShot;
    void main(){
      vec2 d=st-focus, q=d*vec2(aspect,1.);
      float r=length(q);
      float framing=mix(1.,1.95,1.-smoothstep(.5,1.35,aspect));
      float edge=smoothstep(.07,.51,length(vec2(q.x*framing,q.y*1.23)));
      float dep=texture2D(depthMap,st).x;
      float z=.062*540./(540.-dep*(540.-.062));
      float nearWeight=1.-smoothstep(2.,36.,z);
      float guard=smoothstep(.108,.17,length(vec2(q.x,(q.y+.135)*.54)));
      float wave=0.;
      if(lightShot<.5 && pulseAge>0. && pulseAge<.36){
        float a=atan(q.y,q.x);
        float front=.08+2.5*pulseAge+.007*sin(a*13.)+.004*sin(a*23.);
        float x=(r-front)/(.02+.07*pulseAge);
        wave=exp(-x*x)*(1.-smoothstep(.13,.36,pulseAge))*guard;
      }
      // A planar front travelling from the vanishing point out to the buildings.
      float front=max(0.,pulseAge)*2.6;
      float dist=abs(q.x)+.26*abs(q.y);
      float crest=exp(-abs(dist-front)*29.)*burst*lightShot*guard;
      float inside=lightShot*smoothstep(dist-.06,dist+.06,front)*cold;
      vec2 base=st+d*(wave*.046-.10*crest);
      vec3 src=texture2D(colorMap,base).rgb;
      vec2 speed=d*guard*edge*power*(.034+.22*nearWeight+.105*burst);
      vec3 col=src;
      if(length(speed)>.0006){
        vec3 acc=vec3(0.);
        float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.0058388))));
        for(int i=0;i<12;i++){
          float u=(float(i)+seed)/12.;
          vec3 tap=texture2D(colorMap,base+speed*(u-.68)).rgb;
          acc+=tap*(1.+.26*smoothstep(.75,1.,max(tap.r,tap.b)));
        }
        col=mix(src,acc/12.,.9);
      }
      vec3 tint=mix(vec3(1.,.7,.38),vec3(.34,.84,1.),inside);
      if(lightShot>.5 && burst>.01){
        vec3 echo=texture2D(colorMap,st+d*(.22*burst)).rgb;
        col+=max(echo-col,vec3(0.))*vec3(.86,.43,.15)*guard*burst;
        col+=vec3(.42,.82,1.)*crest*.88;
      }
      float bn=dot(col,vec3(.25,.6,.15));
      col=mix(col,(col-.4)*1.09+.4,power);
      col+=tint*(.058*exp(-6.*r)+burst*.16*bn+.33*wave);
      col+=inside*vec3(-.05,.026,.104)*(.4+bn);
      col*=1.-.28*smoothstep(.22,.81,length((st-.5)*vec2(1.1,1.)));
      gl_FragColor=vec4(col,1.);
    }`
})))
const wide=makeWide(renderer,scene,camera,runner.rig,rt,flat,params)
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
let clip=1, mode=3, t=0.5, playing=!reduced, rate=1, dirty=true, seek=true
const versions=[...document.querySelectorAll('nav button')]
const scenes=[...document.querySelectorAll('#clips button')]
function sync(){
  versions.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)))
  scenes.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===clip)))
  $('#play').textContent=playing?'暂停':'播放'
  $('#track').classList.toggle('event',clip!==1)
  $('#rate').textContent=rate+'×'
  $('#info').textContent='同轨直跑  ·  '+clips[clip].v+' 单位/秒  ·  '+(clip===1?'点击画面隐藏控制栏':'2.25 秒突破')
  dirty=true
}
versions.forEach((b,i)=>b.onclick=()=>{mode=i;sync()})
scenes.forEach((b,i)=>b.onclick=()=>{clip=i;t=0;seek=true;sync()})
$('#play').onclick=()=>{playing=!playing;sync()}
$('#rate').onclick=()=>{rate=rate===1?.25:1;sync()}
$('#time').oninput=e=>{t=+e.target.value;playing=false;seek=true;sync()}
window.onkeydown=e=>{
  if(e.code==='Space' && !e.repeat && e.target.tagName!=='BUTTON'){
    e.preventDefault()
    $('#play').click()
  }
  if(e.code==='KeyH')document.body.classList.toggle('hide')
  if(['Digit1','Digit2','Digit3','Digit4'].includes(e.code))versions[+e.key-1].click()
}
canvas.onclick=()=>document.body.classList.toggle('hide')
function resize(){
  const w=innerWidth,h=innerHeight,s=Math.min(devicePixelRatio,Math.sqrt(1750000/(w*h)))
  renderer.setSize(Math.floor(w*s),Math.floor(h*s),false)
  rt.setSize(canvas.width,canvas.height)
  params.aspect.value=camera.aspect=w/h
  dirty=true
}
window.addEventListener('resize',resize)
resize()
sync()
const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
const forward=new T.Vector3()
function draw(dt){
  const shot=clips[clip],v=shot.v, s=clamp(v/105), e=t-2.25
  const event=clip!==1, light=clip===2
  const pre=event?smooth(light?-.55:-.22,0,e)*(1-smooth(0,.08,e)):0
  const release=event?smooth(0,.09,e)*(1-smooth(.09,light?.68:.42,e)):0
  const broken=event?smooth(0,.15,e):0
  const power=[.66,.91,1][clip]*(1-pre*.72)
  const z=(2.5-t)*v, game=shot.t+e
  Object.assign(p,{v,z,game,elapsed:t})
  const wt=light?-Math.max(0,e):t
  world.refresh(p,0)
  world.moveTraffic(p,wt)
  world.draw(p,wt)
  const index=Math.min(299,Math.floor(t*60)), fraction=t*60-index
  const pose=shot.poses[index],next=shot.poses[index+1]
  bones.forEach((b,i)=>{
    b.position.copy(pose[i][0]).lerp(next[i][0],fraction)
    b.quaternion.copy(pose[i][1]).slerp(next[i][1],fraction)
  })
  runner.rig.position.z=shadows.position.z=wake.position.z=z
  env.hero.value.set(0,.93,z)
  env.sun.value.set(.008+Math.sin(wt*.012)*.15,.126+.09*Math.sin(.023*wt),-1).normalize()
  const portrait=Math.max(0,.83-camera.aspect)*20
  let range=5.2+s*.86,h=2.02+s*.99, pitch=-.106-.055*s
  camera.fov=54+18*s+portrait
  if(mode!==0){
    const kick=reduced?0:release, pull=reduced?0:pre
    range=[4.48,4.08,3.94][clip]-.17*pull+.33*kick
    h=[1.86,1.67,1.59][clip]-.08*kick
    pitch=[-.05,-.032,-.018][clip]
    camera.fov=[65,71,73][clip]+portrait-3*pull+6*kick+(event?1.5*broken:0)
  }
  let offset=0
  if(mode===3){
    const vertical=1-smooth(.56,1.18,camera.aspect)
    const kick=reduced?0:release, pull=reduced?0:pre
    range=[7.4,8.75,9][clip]-vertical*1.6+.62*kick-.4*pull
    h=[2.64,2.72,2.78][clip]
    pitch=-.046
    camera.fov=[79,88,90][clip]-5*pull+6*kick
    offset=reduced?0:(.52-.31*vertical)*Math.sin(2*Math.PI*t/5+.4)
  }
  camera.position.set(offset,h,z+range)
  camera.rotation.set(pitch,0,0,'YXZ')
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  sky(camera,0,dt,wt,s)
  if(seek){
    fx.clear()
    for(let i=12;i>0;i--)fx.update({...p,z:z+i*v/60,elapsed:t-i/60},1/60,1,'city')
  }
  if(dt || seek){
    if(event && e>=0 && e<.59)fx.pop=1-e*1.7+dt*1.7
    fx.update(p,dt,1,'city')
  }
  original.visible=fx.lines.visible=mode<2
  extras.visible=mode>=2
  wake.visible=mode===2
  if(mode>=2){
    forward.set(offset,h,z-100).project(camera)
    params.focus.value.set(.5+.5*forward.x,.5+.5*forward.y)
    params.time.value=t
    params.power.value=power*(reduced?.48:1)
    params.burst.value=reduced?0:release
    params.cold.value=light?broken:0
    params.lightShot.value=light&&!reduced?1:0
    params.pulseAge.value=event&&!reduced?e:-1
    if(mode===3){
      wide(z,(reduced?.47:1)*([.73,.98,1.06][clip]-.52*pre+.14*release),t*v/79)
    }else{
      renderer.setRenderTarget(rt)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      renderer.render(post,flat)
    }
  }else renderer.render(scene,camera)
  $('#time').value=t
  $('#clock').textContent=t.toFixed(2)+' / 5.00 s'
  dirty=seek=false
}
let last
function frame(now){
  const dt=last&&playing&&!document.hidden&&!seek?Math.min((now-last)/1000,.1)*rate:0
  last=now
  t+=dt
  if(t>5){t%=5;seek=true}
  if(dirty||dt)draw(dt)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
