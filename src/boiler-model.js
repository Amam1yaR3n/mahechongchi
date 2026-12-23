import { Matrix4 } from 'three'
import { section } from './animal-facets.js'
import { clamp } from './rules.js'
import { axis, hoop, stackX, leverX, leverZ, ventX, dialY, barrelPose, ease, charge,
  drainTime, wheelTime, wheelBounce, brickBounce, coverTime, flueTime, dialTime } from './boiler.js'

const ink=0x202033,iron=0x34394b,steel=0x51576a,brass=0xf7af46,copper=0xc86832
const red=0xdf3923,cream=0xffe8b4,blue=0x396171,sides=[-1,1],tau=2*Math.PI
// Profile in (axial position, radius, colour of preceding strip).
// Reversing the profile back along the inside leaves a real opening.
function turned(profile,n=14){
  return section((_,hull,tri)=>{
    const at=([x,r],i)=>[x,r*Math.cos(tau*i/n),r*Math.sin(tau*i/n)]
    for(let k=1;k<profile.length;k++){
      const a=profile[k-1],b=profile[k]
      for(let i=0;i<n;i++){
        if(a[1])tri(at(a,i),at(a,i+1),at(b,i),b[2])
        if(b[1])tri(at(b,i),at(a,i+1),at(b,i+1),b[2])
      }
    }
  })
}

const boilerShell=turned([
  [-2.133,0],[-2.133,.894,iron],[-2.054,1.06,steel],[-1.976,1.06,ink],
  [-1.976,hoop,ink],[-1.8,hoop,copper],[-1.8,1.067,brass],
  [1.8,1.067,blue],[1.8,hoop,brass],[1.979,hoop,copper],[1.979,1.059,ink],
  [2.055,1.059,iron],[2.135,.967,steel],[2.135,.734,iron],[2.142,.661,brass],
  [1.865,.661,ink],[1.81,0,0x100f19]
])
const boilerHoop=turned([[-.083,1.051],[-.083,hoop,ink],[-.046,hoop,brass],[.046,hoop,iron],[.083,hoop,brass],[.083,1.051,ink]])
const boilerHatch=turned([[-.069,0],[-.069,.725,ink],[.019,.725,iron],[.052,.685,brass],[.052,.597,copper],
  [.113,.533,0x9b3923],[.113,0,0xae4325]])
const boilerFlue=turned([[0,0],[0,.394,ink],[.146,.394,iron],[.218,.287,steel],[.27,.287,brass],
  [.27,.219,ink],[1.415,.219,iron],[1.44,.257,brass],[1.52,.257,brass],[1.758,.394,ink],
  [1.883,.394,iron],[1.883,.307,steel],[1.473,.197,ink],[1.473,0,0x12101e]],10)
const boilerGauge=turned([[-.136,0],[-.136,.354,iron],[-.064,.404,copper],[.088,.404,brass],
  [.123,.352,copper],[.123,.331,ink],[.119,.316,iron],[.119,0,cream]],16)

export const boilerGeometry={boilerShell,boilerHoop,boilerHatch,boilerFlue,boilerGauge}
const frame=new Matrix4(),part=new Matrix4(),child=new Matrix4()
function box(b,...args){b.put('box',...args)}
function cyl(b,x,y,z,d,h,c,rx=0,rz=0){b.put('band',x,y,z,d,h,d,c,0,rx,rz)}
function stub(b,x,y,z,d,h,c){cyl(b,x,y,z,d,h,c,Math.PI/2)}

function vessel(b,near){
  b.put('boilerShell',0,0,0,1,1,1,0xffffff)
  for(const s of sides){
    b.put('boilerHoop',s*1.237,0,0,1,1,1,0xffffff)
    if(near)for(let i=0;i<10;i++){
      const a=tau*i/10
      cyl(b,s*1.895,1.092*Math.cos(a),1.092*Math.sin(a),.091,.095,brass,a)
    }
  }
  if(near)for(let i=0;i<12;i++){
    const a=tau*i/12
    cyl(b,2.15,.863*Math.cos(a),.863*Math.sin(a),.11,.075,brass,0,Math.PI/2)
  }
}

function hatch(b){
  b.put('boilerHatch',0,0,0,1,1,1,0xffffff)
  for(const s of sides){
    box(b,.134,s*.266,0,.083,.103,1.12,ink)
    box(b,.173,s*.266,-.529,.127,.22,.138,brass)
  }
  box(b,.215,0,.377,.104,.789,.101,iron)
  cyl(b,.224,0,0,.264,.224,brass,0,Math.PI/2)
}

function gauge(b,pressure,near){
  b.put('boilerGauge',0,0,0,1,1,1,0xffffff,-Math.PI/2)
  if(near)for(let j=0;j<=10;j++){
    const a=-2.17+j*.434
    box(b,.266*Math.sin(a),.266*Math.cos(a),.13,j>7?.041:.022,j%2?.046:.072,.015,j>7?red:ink,0,0,-a)
  }
  const a=-2.17+3.84*pressure
  box(b,.094*Math.sin(a),.094*Math.cos(a),.15,.043,.313,.032,red,0,0,-a)
  stub(b,0,0,.181,.091,.067,ink)
}

function valve(b){
  b.put('stopValve',0,0,0,1.036,1.036,1.036,red)
  for(const a of [0,Math.PI/3,-Math.PI/3])box(b,0,0,0,.057,.54,.061,red,0,0,a)
  stub(b,0,0,.046,.166,.156,brass)
  stub(b,0,0,-.241,.146,.466,iron)
}

function hearth(b,near){
  box(b,0,.097,0,3.93,.194,1.92,iron)
  box(b,0,.49,0,3.766,.716,1.785,0x913e2a)
  if(near)for(let j=0;j<3;j++){
    for(let k=0;k<6;k++){
      const x=-1.557+k*.623
      box(b,x,.299+.221*j,.887,.606,.207,.046,(j+k)%3===0?0xd96839:0xb95029)
    }
  }
  box(b,0,.863,0,3.916,.164,1.92,ink)
  for(const s of sides){
    box(b,s*1.237,1.039,0,.325,.581,1.855,iron)
    box(b,s*1.237,1.117,.93,.172,.305,.06,brass)
  }
  box(b,-.313,.518,.94,1.136,.718,.137,ink)
  box(b,-.313,.502,1.014,.956,.527,.067,copper)
  box(b,-.313,.49,1.063,.852,.39,.059,0x421d23)
  for(let i=-2;i<=2;i++)b.put('glow',-.313+i*.161,.49,1.101,.081,.274,.031,0xff7b19)
}

function fittings(b,near,release){
  b.put('boilerFlue',stackX,2.762,0,1,1,1,0xffffff,0,0,Math.PI/2)
  cyl(b,ventX,2.946,0,.528,.351,copper)
  cyl(b,ventX,3.097,0,.534,.114,brass)
  cyl(b,ventX,3.238,0,.22,.252,iron)
  cyl(b,ventX,3.369,0,.338,.116,brass)
  cyl(b,leverX,2.854,0,.38,.266,copper)
  cyl(b,leverX,3.036,0,.18,.385,brass)
  stub(b,leverX,dialY,.174,.219,.45,iron)
  cyl(b,leverX,2.143,1.085,.147,1.42,copper)
  for(const y of [1.493,2.239,2.704])cyl(b,leverX,y,1.085,.218,.105,brass)
  stub(b,leverX,2.823,.55,.149,1.166,copper)
  stub(b,leverX,1.413,1.088,.315,.457,brass)
  if(!release){
    b.transform=part.makeTranslation(leverX,dialY,.491).premultiply(frame)
    gauge(b,1,near)
    b.transform=part.makeTranslation(leverX,1.413,leverZ).premultiply(frame)
    valve(b)
  }
}

export function drawBoiler(b,o,near){
  if(o.hit)return
  const parent=b.transform
  b.transform=frame.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  b.put('sandShadow',.19,.009,.08,6.69,1,3.94,0x190f24)
  hearth(b,near)
  b.transform=part.makeTranslation(0,axis,0).premultiply(frame)
  vessel(b,near)
  b.transform=part.makeTranslation(2.166,axis,0).premultiply(frame)
  hatch(b)
  b.transform=frame
  fittings(b,near,o.release)
  b.transform=parent
}

function exhaust(b,o,time,reduced){
  for(let i=0;i<(reduced?3:6);i++){
    const u=(time*.57+o.phase+i*.167)%1
    const d=(.33+.59*u)*Math.min(1,4*(1-u))
    b.put('ventSteam',stackX-u*u*1.46,4.666+u*2.17,.12*Math.sin(i*3+u*4),
      d,d*1.27,d,0x685d6a,i+u)
  }
}

// The plume samples the pressure when each puff left the relief port.
// The gauge remains legible as the last puffs drift clear of the valve.
function vent(b,o,t,pressure){
  const n=o.release.reduced?9:22
  if(t<3.45){
    for(let j=0;j<n;j++){
      const age=(t+j*.9/n)%.9,at=t-age
      if(at<0||at>drainTime)continue
      const head=1-ease(at/drainTime),u=age/.9
      const w=(.287+1.19*u)*Math.sqrt(head)*(1-ease((u-.53)/.47))
      const x=ventX-1.25*u*u+u*.36*Math.sin(5*j+at*4)
      const y=3.434+u*(2.84+head*2.18)
      b.put('ventSteam',x,y,.43*u*Math.cos(4*j),w,1.37*w,w,0xe4f5ff,u+j)
    }
    const push=.145*Math.min(1,t*8)*pressure
    if(push>.004)cyl(b,ventX,3.403+push,0,.31,.068,ink)
  }
  b.transform=part.makeTranslation(leverX,dialY,.491).premultiply(frame)
  gauge(b,pressure,true)
  b.transform=frame
}

function looseWheel(b,t,force){
  if(t>1.66)return
  const f=clamp(t/wheelTime)
  const r=f*f*Math.PI*.5
  const y=1.413*(1-f*f)+.487*f*f+1.464*f*(1-f)+.19*Math.max(0,Math.sin(Math.PI*clamp((t-wheelTime)/wheelBounce)))
  b.transform=part.makeRotationX(-r).multiply(child.makeRotationZ(-6.35*t))
    .setPosition(leverX+force*1.41*t,y,leverZ+force*(2.77*t-.73*t*t)).premultiply(frame)
  b.opacity=1-ease((t-1.12)/.54)
  valve(b)
  b.opacity=1
  b.transform=frame
}

function masonry(b,t,{bricks,sparks}){
  box(b,0,.097,0,3.93,.194,1.92,iron)
  for(let j=0;j<bricks.length;j++){
    const {x,h,vx,vy,vz,land}=bricks[j]
    const u=clamp(t/land),v=clamp((t-land)/brickBounce)
    const travel=u*land+brickBounce*v*(1-v*.5)
    const angle=Math.PI*(j%2?1:-1)*u
    const y=h+land*u*(vy-9*land*u)+.161*Math.sin(Math.PI*v)
    box(b,x+vx*travel,y+.17*Math.abs(Math.sin(angle)),.68+vz*travel,
      .606,.207,.416,j%2?0xd96839:0x973821,travel*4.2,angle)
  }
  if(t<.97)for(let i=0;i<sparks.length;i++){
    const {vy,a}=sparks[i]
    const y=.48+t*(vy-10*t)
    if(y>0)b.put('glow',-.31+Math.cos(a)*t*3.77,y,1.1+t*Math.sin(a)*3.34,.058,.121,.055,
      i%2?0xffad23:0xff5c16,a,t*7.42)
  }
}

function eject(b,o,t){
  const {pressure,force,reduced}=o.wreck
  const pose=barrelPose(o.wreck,t)
  b.opacity=1-ease((t-2.01)/.63)
  masonry(b,t,o.wreck)
  b.put('sandShadow',pose.x,.044,pose.z,6.82,1,3.84,0x211725)
  b.transform=part.makeRotationX(pose.angle).setPosition(pose.x,pose.y,pose.z).premultiply(frame)
  vessel(b,true)
  b.transform=frame
  // The fire-side cover springs away from the open flange. It stays
  // with the shell for the first instant, then skids on its back face.
  const v=clamp(t/coverTime),s=v*(2-v)
  const a=Math.PI*.5*ease(v)
  const endX=2.166+force*5.92*s+pose.x*.39
  const endY=axis*(1-v*v)+.112*v*v+force*5.33*v*(1-v)
  b.transform=part.makeRotationZ(a).multiply(child.makeRotationX(4.45*s))
    .setPosition(endX,endY,s*(1.21+force)).premultiply(frame)
  hatch(b)
  b.transform=frame
  // Flue flips to the opposite side, its lip and foot at equal radii.
  const f=clamp(t/flueTime),h=(1-f*f)*2.762+.394*f*f+4.88*f*(1-f)
  b.put('boilerFlue',stackX-2.47*f,h,-1.15*f,1,1,1,0xffffff,0,0,Math.PI*(.5+.5*ease(f)))
  const g=clamp(t/dialTime)
  b.transform=part.makeRotationX(-Math.PI*.5*ease(g)).multiply(child.makeRotationZ(-7*g))
    .setPosition(leverX+1.538*g,dialY*(1-g*g)+.143*g*g+6.94*g*(1-g),.491-1.631*g).premultiply(frame)
  gauge(b,pressure,true)
  b.transform=frame
  if(t<1.45)for(let i=0;i<(reduced?8:24);i++){
    const at=.019*i,u=(t-at)/.98
    if(u<=0||u>=1)continue
    const w=Math.sin(Math.PI*u)**.67*(.34+pressure*1.22)
    const along=i%2===0,origin=barrelPose(o.wreck,at)
    const x=along?origin.x+2.04+(2.7+pressure*2.3)*u:1.81*Math.sin(3.9*i)*(1+u)
    const y=along?origin.y+u*(.79+.42*Math.sin(3*i)):1.25+u*(2.41+pressure*2.71)
    const z=along?origin.z+u*o.wreck.vz*.63:.42
    b.put('ventSteam',x,y,z+u*Math.cos(4*i)*1.89,w*1.28,w,w,0xe9f3ff,i+u)
  }
}

// The shell and brickwork are cached in the static batch until impact.
export function drawBoilerEffects(b,o,time,reduced){
  if(o.hit&&(!o.wreck||time-o.wreck.start>=2.64))return
  const parent=b.transform,opacity=b.opacity
  b.transform=frame.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  if(o.release)looseWheel(b,time-o.release.start,o.release.reduced?.59:1)
  if(o.hit){
    if(!o.release)looseWheel(b,time-o.wreck.start,o.wreck.force)
    eject(b,o,time-o.wreck.start)
  }else{
    exhaust(b,o,time,reduced)
    if(o.release)vent(b,o,time-o.release.start,charge(o,time))
  }
  b.transform=parent
  b.opacity=opacity
}
