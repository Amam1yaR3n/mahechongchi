import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Matrix4, Euler, Vector3 } from 'three'
import { drawHorse, horseGeometry } from './courser-model.js'
import { drawBear, bearGeometry } from './bear-model.js'
import { drawDeer, deerGeometry } from './deer-model.js'
import { drawRhino, rhinoGeometry } from './rhino-model.js'
import { drawSaber, saberGeometry } from './saber-model.js'
import { clamp, mix } from './rules.js'
import { elevation } from './terrain.js'
import { smooth } from './motion.js'

// A broad back and a narrower chest and rump, with the same flat facets
// as the rest of the landscape. Local forward is -Z.
function body() {
  const points=[]
  const ring=(z,w,h,y)=>Array.from({length:10},(_,i)=>{
    const a=(i+.5)*Math.PI/5
    return [w*Math.sin(a),y+h*Math.cos(a),z]
  })
  const ribs=[ring(-.5,.26,.29,.045),ring(-.31,.48,.49,.05),
    ring(.04,.52,.51,0),ring(.34,.46,.45,-.016),ring(.5,.24,.28,-.04)]
  for (let i=0;i<10;i++) {
    const j=(i+1)%10
    for (let k=1;k<ribs.length;k++) {
      const a=ribs[k-1], b=ribs[k]
      points.push(...a[i],...b[i],...a[j],...a[j],...b[i],...b[j])
    }
    points.push(...ribs[0][i],...ribs[0][j],0,0,-.5,...ribs[4][j],...ribs[4][i],0,0,.5)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.computeVertexNormals()
  return g
}

export const animalGeometry={
  ...horseGeometry, ...saberGeometry, ...rhinoGeometry, ...deerGeometry, ...bearGeometry,
  haunch:body(), limb:new CylinderGeometry(.4,.52,1,7).toNonIndexed(),
  taper:new CylinderGeometry(.1,.52,1,7).toNonIndexed(),
}
const root=new Matrix4(), angles=new Euler(), scale=new Vector3()
const ivory=0xffedbf, eye=0x20151a

// +Y points along the limb. Each segment shares its endpoints with
// the next, including while the torso banks or pitches in the air.
function bone(b,x,y,z,X,Y,Z,w,c,tip=false) {
  const dx=X-x, dy=Y-y, dz=Z-z, span=Math.hypot(dx,dz)
  b.put(tip?'taper':'limb',(X+x)/2,(Y+y)/2,(Z+z)/2,w,Math.hypot(dy,span)+w*.12,w,c,
    Math.atan2(dx,dz),Math.atan2(span,dy))
}

function legs(b,o,cy,phase,tuck,near,mammoth) {
  const s=Math.sin(o.yaw), c=Math.cos(o.yaw)
  const foot=mammoth ? 0x462f2b : 0x536038
  const kick=o.flight?.rate ? tuck : 0
  for (const side of [-1,1]) for (const end of [-1,1]) {
    const x=side*1.14, z=end*1.88
    // The forelegs of a brachiosaur reach the high shoulder. Keep all
    // four foot contacts on the terrain throughout the stride.
    const hip=cy-(mammoth ? 0 : end*.57)
    const t=phase+(side<0 ? Math.PI : 0)+(end>0 ? Math.PI*.53 : 0)+(o.flight?.age||0)*7
    const step=Math.sin(t)*o.walk
    const pawZ=z+.46*Math.cos(t)*o.walk+end*tuck*(.61+.31*Math.cos(t))+kick*.62*Math.sin(1.6*t)
    const touch=o.flight ? clamp(1-(o.y-o.flight.ground)) : 1
    const floor=elevation(o.tile.land,o.x+(c*x+s*pawZ)*o.size,o.z+(-s*x+c*pawZ)*o.size)
    const ground=touch*clamp((floor-o.y)/o.size,-.9,.96)
    const pawY=.24+ground+Math.max(0,step)*.5+tuck*(.88+.34*Math.sin(t))
    const pawX=x+side*(.48*tuck+kick*(.24+.29*Math.cos(1.28*t)))
    if (near) {
      const kneeZ=mix(z,pawZ,.45)+end*(.16+.25*Math.max(0,step)+.26*tuck)
      const kneeY=mix(hip-.39,pawY,.54)
      bone(b,x,hip-.34,z,x,kneeY,kneeZ,1.2,o.color)
      bone(b,x,kneeY,kneeZ,pawX,pawY,pawZ,.87,o.color)
      b.put('rock',pawX,pawY,pawZ,.95,.52,1.15,foot)
    } else bone(b,x,hip-.36,z,pawX,pawY,pawZ,1,o.color)
  }
}

function mammothHead(b,o,cy,t,motion,near,whip) {
  const y=cy+.39+.15*Math.cos(t)+motion*.33
  const hair=0x623a30
  b.put('haunch',0,cy+.77,-1.02,3.27,2.42,3.52,0x8a5541)
  b.put('haunch',0,y,-3.17,2.95,3.14,2.63,o.color,.035*Math.sin(t),.1)
  for (const side of [-1,1]) {
    b.put('stone',side*1.36,y-.04,-2.85,1.16,2.15,1.61,hair,side*(.22+.14*Math.sin(t)),0,side*.18)
    if (near) {
      b.put('stone',side*1.09,y+.17,-4.04,.29,.3,.29,eye)
      for (let k=0;k<5;k++)
        b.put('peak',side*1.4,cy-1.05,-2+k,1,1.3+.29*Math.sin(k*5),1.11,hair,0,Math.PI)
    }
    const X=side*(1.55+.12*motion)
    bone(b,side*.85,y-.42,-3.98,X,y-1.21,-5.08,.47,ivory)
    bone(b,X,y-1.21,-5.08,X*1.06,y-.93,-5.92,.35,ivory)
    bone(b,X*1.06,y-.93,-5.92,X*.84,y+.05,-6.44,.27,ivory,true)
  }
  const sway=.46*Math.sin(t*.83)+.92*whip+(o.alert ? o.alert.side*o.alert.amount : 0), lift=.29*Math.cos(t)+.91*motion
  bone(b,0,y+.24,-4.13,sway*.36,y-1.3,-4.84,1.01,hair)
  bone(b,sway*.36,y-1.3,-4.84,sway,y-2.55+lift*.43,-5.1,.75,hair)
  bone(b,sway,y-2.55+lift*.43,-5.1,sway*1.29,y-2.81+lift,-5.93-.61*motion,.53,hair)
  bone(b,0,cy+.31,2.92,sway,cy-1.48,3.33,.26,hair,true)
}

const joint=new Vector3(), up=new Vector3(), bendSide=new Vector3()
// Work in torso space so the same ground plane works upside down. Redirect
// the part of a segment below ground sideways, keeping the bone length.
function bendJoint(o,x,y,z,dx,dy,dz,radius) {
  joint.set(dx,dy,dz)
  if (o.flight?.rate && o.type!=='beast') {
    const height=up.x*x+up.y*y+up.z*z+(root.elements[13]-o.flight.ground)/o.size
    const drop=joint.dot(up), limit=radius-height
    if (drop<limit) {
      const length=joint.length()
      const vertical=Math.min(limit,length)
      joint.addScaledVector(up,-drop).addScaledVector(bendSide,limit-drop)
        .setLength(Math.sqrt(Math.max(0,length*length-vertical*vertical)))
        .addScaledVector(up,vertical)
    }
  }
  joint.x+=x
  joint.y+=y
  joint.z+=z
  return joint
}

function longNeck(b,o,cy,t,motion,near,water,turn,whip) {
  const c=o.color, accent=water ? 0x449381 : 0x9fab52
  const bend=Math.sin(t*.59)*.43+(o.alert ? .94*o.alert.side*o.alert.amount : 0)
  const drag=water ? o.flight?.drag||0 : 0
  const graze=(1-o.walk)*1.2
  let x=0, y=cy+(water ? .38 : 1.05), z=water ? -4.45 : -2.05
  const span=water ? 1.86 : 1.78
  for (let i=0;i<4;i++) {
    const lag=whip*Math.sin(turn-.46*i)
    const a=(water ? .74+.11*i : .16+.11*i)+.09*Math.sin(t-i*.54)+.22*graze-.27*motion+.37*lag-.23*drag
    const {x:X,y:Y,z:Z}=bendJoint(o,x,y,z,bend*.42+.41*lag,Math.cos(a)*span,-Math.sin(a)*span,i===3 ? 1.65 : .88)
    bone(b,x,y,z,X,Y,Z,water ? 1.46-i*.19 : 2.08-i*.34,c)
    x=X;y=Y;z=Z
  }
  b.put('haunch',x,y,z-.61,water ? 1.4 : 1.74,water ? .98 : 1.53,2.52,c,0,-.09-.13*graze)
  b.put('haunch',x,y-.33,z-1.33,water ? 1.15 : 1.47,.55,1.43,accent)
  if (!water) b.put('haunch',x,y+.54,z-.56,1.36,1.18,1.54,c,0,-.32)
  if (near) for (const side of [-1,1]) {
    b.put('stone',x+side*(water ? .62 : .77),y+.19,z-.88,.34,.34,.34,eye)
    b.put('stone',x+side*.46,y-.01,z-1.85,.16,.13,.21,eye)
    if (!water) for (let i=0;i<4;i++)
      b.put('stone',side*1.5,cy+.77,-1.48+i*.95,.49,.62,.8,accent,0,0,side*.29)
  }
  x=0; y=cy+.07; z=water ? 4.2 : 2.35
  for (let i=0;i<4;i++) {
    const dx=(water ? .86 : .57)*Math.sin(t*.86-i*.49)-.68*whip*Math.cos(turn-.58*i)
    const dy=-.31+.13*Math.sin(t-i*.5)+.48*motion-.77*whip*Math.sin(turn-.58*i)-drag*(.4+.18*i)
    const {x:X,y:Y,z:Z}=bendJoint(o,x,y,z,dx,dy,water ? .84 : 1.42,.76-i*.18)
    bone(b,x,y,z,X,Y,Z,1.72-i*.39,c,i===3)
    x=X;y=Y;z=Z
  }
}

export function drawAnimal(b,o,near) {
  if(o.type==='horse')return drawHorse(b,o,near)
  if(o.type==='caveBear')return drawBear(b,o,near)
  if(o.type==='giantDeer')return drawDeer(b,o,near)
  if(o.type==='woollyRhino')return drawRhino(b,o,near)
  if(o.type==='saberCat')return drawSaber(b,o,near)
  const size=o.size
  const f=o.flight, water=o.type==='beast', mammoth=o.tile.age===3
  const tuck=f?.tuck||0, t=o.phase*2.14
  const turn=f?.rate ? f.age*f.rate : water ? (f?.age||0)*9 : 0
  const whip=f?.rate || water ? tuck : 0
  const swing=(o.alert?.amount??0)+tuck*(.68+.32*Math.sin(t*2))
  const breathing=Math.sin(t*.71)*.046
  const dive=water ? 6.9*smooth(.78,.987,Math.sin(o.phase*.33))*
    (f ? 1-smooth(0,.27,f.age)+smooth(.27,1.6,f.settle) : 1) : 0
  const cy=(water ? .43+.4*Math.sin(t*.59)-dive : 3.36+.096*o.walk*Math.cos(o.stride*2))
    +breathing-(f?.dip||0)
  if (water && near && !f && dive<2) {
    const c=Math.cos(o.yaw), s=Math.sin(o.yaw)
    for (const side of [-1,1]) for (let i=0;i<8;i++) {
      const time=i/8+o.phase*.46+side*.19, u=time-Math.floor(time)
      const x=side*(2.35+u*3.9)*size, z=(-3+u*12)*size
      const foam=Math.sin(Math.PI*u)*(1-dive*.5)*size
      b.put('stone',o.x+x*c+z*s,.09,o.z-x*s+z*c,.5*foam,.23*foam,1.74*foam,
        0x94e3f1,o.yaw+side*.32)
    }
  }
  if (!water && near) b.put('sandShadow',o.x,(f?.ground??o.y)+.065,o.z,6*size,.01,9*size,0x372f3d,o.yaw)
  root.makeRotationFromEuler(angles.set(f?.pitch||0,o.yaw,(f?.roll||0)+.036*o.walk*Math.sin(o.stride),'YXZ'))
  const m=root.elements
  // Keep the pivot at the scaled torso, and the ground/water plane at o.y.
  const height=cy*size
  root.setPosition(o.x-m[4]*height,o.y+(1-m[5])*height,o.z-m[6]*height)
  if (f?.rate && !mammoth && !water) {
    up.set(m[1],m[5],m[9])
    bendSide.set(m[0],m[4],m[8]).multiplyScalar(f.side)
  }
  b.transform=root.scale(scale.setScalar(size))
  b.put('haunch',0,cy,0,water ? 5.5 : 3.78,water ? 3.45 : 3.43,water ? 10 : 6.13,o.color,0,water || mammoth ? 0 : .24)
  if (water) {
    for (const side of [-1,1]) for (const end of [-1,1]) {
      const stroke=t+end*1.3+side*.28+turn*.91
      const flap=.44*Math.sin(stroke)+tuck*(.25+.73*Math.sin(stroke+side))
      const sweep=.4+.21*Math.cos(stroke)+tuck*.21
      const span=2.55*Math.cos(flap)
      b.put('stone',side*(2.08+span*Math.cos(sweep)),cy-.3+2.55*Math.sin(flap),
        end*2.38+span*Math.sin(sweep),5.64,.68,2.4,0x327c74,-side*sweep,0,side*flap)
    }
  } else legs(b,o,cy,o.stride,tuck,near,mammoth)
  if (mammoth) mammothHead(b,o,cy,t,swing,near,whip*Math.sin(turn-.7))
  else longNeck(b,o,cy,t,swing,near,water,turn,whip)
  b.transform=null
}
