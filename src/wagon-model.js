import { CylinderGeometry, Matrix4, TorusGeometry } from 'three'
import { section } from './animal-facets.js'
import { coalLoad, coalPose, gauge, hinge, railTop, trayAngle, wagonPose, wheelRadius } from './coal-wagon.js'
import { clamp } from './rules.js'

const steel=0x393649,edge=0x525367,black=0x222133,rust=0x8a3223
const orange=0xe06529,cream=0xffd77e,brass=0xd9943c,sides=[-1,1]
const slope=.4,tilt=Math.atan(slope)

// Hollow steel skip. The inner walls and floor remain visible when empty.
const hopper=section((_,hull)=>{
  const block=(color,lo,hi)=>{
    const v=[]
    for(const [y,w,d] of [lo,hi])for(const s of sides)for(const t of sides)v.push([s*w,y,t*d])
    hull(color,v)
  }
  block(steel,[.868,.466,1.399],[.941,.504,1.399])
  for(const s of sides){
    const wall=[],liner=[],end=[]
    for(const [y,x] of [[.884,.467],[2.049,.933]]){
      for(const f of sides){
        wall.push([s*x,y,f*1.39],[s*(x-.068),y,f*1.39])
        liner.push([s*(x-.067),y,f*1.39],[s*(x-.084),y,f*1.39])
        end.push([f*x,y,s*1.378],[f*x,y,s*1.456])
      }
    }
    hull(orange,wall)
    hull(0x733933,liner)
    hull(0xc84925,end)
  }
})

const brakeRim=new TorusGeometry(.215,.023,5,12).toNonIndexed()
brakeRim.computeVertexNormals()
const railWheel=new CylinderGeometry(.5,.5,1,16).rotateZ(Math.PI/2).toNonIndexed()
railWheel.computeVertexNormals()
export const wagonGeometry={hopper,brakeRim,railWheel}
const chassis=new Matrix4(),tray=new Matrix4()

export function drawWagon(b,o,near,time){
  const parent=b.transform,opacity=b.opacity
  const wreck=o.wreck,elapsed=wreck?time-wreck.start:0
  if(elapsed>2.7)return
  const pose=wagonPose(o,time)
  function box(...args){b.put('box',...args)}
  function disc(x,y,z,w,h,c,rx=0,rz=0){b.put('band',x,y,z,w,h,w,c,0,rx,rz)}
  if(wreck)b.opacity=opacity*clamp((2.7-elapsed)/.77)
  b.put('sandShadow',pose.x+.08,.018,pose.z,3.19,1,5.22,0x1c1329)
  chassis.makeRotationZ(pose.roll).setPosition(pose.x+hinge*Math.sin(pose.roll),
    pose.y+hinge*(1-Math.cos(pose.roll)),pose.z)
  b.transform=chassis
  const spin=(o.travel+(wreck?o.speed*elapsed*.58:0))/wheelRadius
  const Y=railTop+wheelRadius
  for(const s of sides){
    const z=s*1.037
    disc(0,Y,z,.139,1.365,black,0,Math.PI/2)
    box(s*.388,.669,0,.176,.203,3.427,steel)
    box(0,.657,s*1.615,1.581,.251,.195,black)
    box(0,.581,s*1.789,.264,.141,.402,edge)
    box(0,.6,s*1.959,.453,.18,.093,steel)
    box(0,1.114,s*1.537,.197,.922,.117,steel)
    disc(0,hinge,s*1.528,.353,.192,black,Math.PI/2)
    disc(0,hinge,s*1.627,.196,.046,brass,Math.PI/2)
    for(const f of sides){
      const x=f*gauge/2
      // The larger flange runs inside each rail, never on the tread.
      b.put('railWheel',x-f*.089,Y,z,.04,.688,.688,black)
      b.put('railWheel',x,Y,z,.156,2*wheelRadius,2*wheelRadius,edge)
      b.put('railWheel',x+f*.079,Y,z,.03,.538,.538,rust)
      disc(x+f*.128,Y,z,.248,.118,black,0,Math.PI/2)
      if(!near)continue
      disc(x+f*.191,Y,z,.142,.039,brass,0,Math.PI/2)
      for(let j=0;j<3;j++)
        box(x+f*.104,Y,z,.027,.476,.038,0xcd512c,0,spin+j*Math.PI/3)
      box(f*.358,1.113,s*1.535,.122,1.079,.11,steel,0,0,f*.689)
      box(f*.574,.659,s*1.716,.235,.079,.031,cream)
    }
  }
  if(near){
    box(0,.75,0,.998,.101,2.88,black)
    disc(0,1.238,1.707,.096,.374,edge,Math.PI/2)
    b.put('brakeRim',0,1.238,1.893,1,1,1,brass)
    for(let j=0;j<2;j++)box(0,1.238,1.896,.042,.412,.038,brass,0,0,.53+j*Math.PI/2)
    disc(0,1.238,1.923,.119,.079,black,Math.PI/2)
  }
  const angle=trayAngle(o,time)
  tray.makeRotationZ(angle).setPosition(hinge*Math.sin(angle),hinge*(1-Math.cos(angle)),0)
  b.transform=tray.premultiply(chassis)
  b.put('hopper',0,0,0,1,1,1,0xffffff)
  for(const s of sides){
    box(s*.918,2.048,0,.133,.116,2.96,steel)
    box(0,2.048,s*1.423,1.755,.116,.118,steel)
    box(s*.546,1.046,0,.079,.186,2.787,rust,0,0,-s*tilt)
    box(s*.886,1.924,0,.041,.121,2.788,cream,0,0,-s*tilt)
    if(!near)continue
    box(s*.936,2.103,0,.097,.019,2.922,edge)
    for(const z of [-1.327,-.5,.5,1.327]){
      box(s*.708,1.445,z,.077,1.209,.081,rust,0,0,-s*tilt)
      for(const h of [1.17,1.798])
        disc(s*(.762+(h-1.445)*slope),h,z,.067,.027,brass,0,Math.PI/2-s*tilt)
    }
    for(const f of sides){
      box(f*.713,1.453,s*1.458,.082,1.188,.065,rust,0,0,-f*tilt)
      box(f*.519,1.8,s*1.466,.304,.104,.033,cream,0,0,f*.51)
    }
  }
  b.transform=null
  const age=o.spill?time-o.spill.start:0
  if(age<2.7){
    if(o.spill)b.opacity=opacity*clamp((2.7-age)/.7)
    for(let i=near||o.spill?0:18;i<coalLoad.length;i++){
      const c=coalPose(o,i,time)
      if(near&&o.spill&&c.y<.84)b.put('sandShadow',o.x+c.x,.017,o.z+c.z,1.65*c.w,1,1.65*c.d,0x130d21)
      b.put('stone',o.x+c.x,c.y,o.z+c.z,c.w,c.h,c.d,c.color,c.yaw,c.pitch,c.roll)
    }
  }
  b.opacity=opacity
  b.transform=parent
}
