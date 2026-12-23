import { Matrix4 } from 'three'
import { runFree, coachBeat, coachLifetime, coachSlide, cabRate, wheelRate, wheelTravel } from './horse-coach.js'
import { section } from './animal-facets.js'

const ink=0x281f2c, iron=0x353144, brass=0xffb750, leather=0x482432
const coat=0xbb572b, chest=0x91371e, sock=0xffdda2, wine=0x971f36
const sides=[-1,1]

// The wheel spins about local X. Leave the gaps between spokes open
// even at road distance, where they define the silhouette.
const coachWheel=section((_,hull,tri)=>{
  const at=(a,r,x)=>[x,r*Math.cos(a),r*Math.sin(a)]
  function ring(points,n,color){
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n
      for(let j=1;j<points.length;j++){
        const p=points[j-1],q=points[j]
        if(p[0])tri(at(a,...p),at(a,...q),at(b,...p),color)
        if(q[0])tri(at(b,...p),at(a,...q),at(b,...q),color)
      }
    }
  }
  ring([[.97,-.074],[.97,.074],[1,.074],[1,-.074],[.97,-.074]],20,ink)
  ring([[.87,-.062],[.87,.062],[.97,.062],[.97,-.062],[.87,-.062]],20,0xcf7132)
  ring([[0,.17],[.17,.17],[.17,-.17],[0,-.17]],10,brass)
  ring([[.15,.106],[.21,.106],[.21,-.106],[.15,-.106]],10,leather)
  for(let i=0;i<10;i++){
    const v=[],a=i*Math.PI/5
    for(const r of [.15,.89])for(const s of sides)for(const t of sides)
      v.push(at(a+s*.032/r,r,t*.036))
    hull(0xe98938,v)
  }
})

// Horizontal octagons give the saloon a tucked sill and overhanging eaves.
const saloon=section((_,hull,tri)=>{
  function tier(y,w,d,h,W,D,c){
    const v=[]
    for(const [Y,X,Z] of [[y,w,d],[y+h,W,D]])
      for(const s of sides)for(const t of sides)
        v.push([s*X,Y,t*(Z-.13)],[s*(X-.13),Y,t*Z])
    hull(c,v)
  }
  tier(.81,.52,.72,.35,.75,1.05,wine)
  tier(1.15,.75,1.05,.47,.77,1.06,0xc5283a)
  tier(1.61,.78,1.07,.055,.78,1.07,brass)
  tier(1.66,.725,1,.73,.77,1.04,0x254153)
  tier(2.38,.79,1.07,.095,.81,1.1,wine)
  tier(2.47,.86,1.15,.08,.86,1.15,ink)
  tier(2.55,.86,1.15,.135,.69,.99,iron)
})

const bayBody=section((loft,hull)=>{
  loft([[-.96,.13,1.46,1.16],[-.78,.32,1.62,.93],[-.47,.354,1.61,.87],
    [.03,.37,1.53,.83],[.46,.35,1.68,.86],[.75,.29,1.57,.89],[.89,.16,1.41,1.09]],
    i=>[0xcf6630,coat,coat,chest,0x742920][i])
  loft([[.26,.14,1.56,1.28],[.6,.293,1.87,1.01],[.83,.216,2.09,1.27],
    [1.02,.173,2.13,1.58],[1.17,.134,2,1.75]],i=>i===0?chest:coat)
  const mane=[]
  for(const s of sides)mane.push([s*.105,1.6,.18],[s*.092,1.96,.62],[s*.055,2.16,.91],
    [s*.047,2.12,1.08],[s*.124,1.94,.92],[s*.14,1.63,.54])
  hull(ink,mane)
})

const bayHead=section((loft,hull)=>{
  loft([[-.16,.12,.13,-.09],[.025,.197,.203,-.215],[.225,.156,.119,-.266],
    [.456,.13,-.098,-.365],[.56,.105,-.173,-.32]],
    (i,k)=>k>=4?leather:i===0?0xdc743b:i>2?chest:coat)
  for(const s of sides)hull(chest,[[s*.04,.136,-.05],[s*.156,.155,-.069],
    [s*.091,.142,.052],[s*.152,.35,.001],[s*.128,.288,.044]])
  hull(0xffe9bf,[[0,.208,.031],[-.065,.173,.157],[.065,.173,.157],
    [.045,.122,.245],[-.045,.122,.245],[.028,-.079,.464],[-.028,-.079,.464],[0,-.18,.287]])
})

export const coachGeometry={ coachWheel, saloon, bayBody, bayHead }

const base=new Matrix4(),body=new Matrix4(),tilt=new Matrix4(),turn=new Matrix4()
const box=(b,...args)=>b.put('box',...args)
function rod(b,x,y,z,X,Y,Z,w,c,shape='box',d=w){
  const dx=X-x,dy=Y-y,dz=Z-z
  b.put(shape,(x+X)/2,(y+Y)/2,(z+Z)/2,w,Math.hypot(dx,dy,dz)+.008,d,c,
    Math.atan2(dx,dz),Math.atan2(Math.hypot(dx,dz),dy))
}

export function hoof(distance,front,side){
  // A diagonal pair shares one beat. During stance the hoof moves back
  // by exactly the distance covered by the horse. Swing meets it at -1.
  const step=2*coachBeat,stance=.4
  const t=((distance/step+(front===(side>0)?0:.5))%1+1)%1
  const u=Math.max(0,(t-stance)/(1-stance)),lift=Math.sin(u*Math.PI)**2
  const z=step*(stance/2-t+u*u*(3-2*u))
  return {z:z+(front?.57:-.61),y:.076+lift*(front?.29:.22),lift}
}

function horse(b,distance,near,free){
  const phase=distance*Math.PI/coachBeat
  const bob=.039*Math.cos(phase*2+.62)
  b.put('bayBody',0,bob,0,1,1,1,0xffffff)
  const headY=1.92+bob+.032*Math.sin(2*phase),nose=1.036+.025*Math.cos(phase*2)
  b.put('bayHead',0,headY,nose,1,1,1,0xffffff)
  const sway=.134*Math.sin(phase+.3)
  rod(b,sway,1.11+bob,-1.18,0,1.51+bob,-.83,.212,ink,'cloth',.243)
  rod(b,1.6*sway,.49+bob,-1.23-.103*Math.cos(phase),sway,1.18+bob,-1.137,.183,ink,'band',.24)
  for(const s of sides){
    for(const front of [true,false]){
      const foot=hoof(distance,front,s)
      const x=s*.192,hip=front?.556:-.583,y=1.255+bob
      const knee=(hip+foot.z)*.5+(front?.041+.268*foot.lift:-.155-.13*foot.lift)
      const ky=.533+bob*.36+foot.lift*.18
      const elbow=.55*hip+.45*knee+(front?-.094:.192)
      rod(b,x,.852+bob,elbow,x,y+.092,hip,front?.252:.313,coat,'cloth',front?.346:.414)
      rod(b,x,ky,knee,x,.941+bob,elbow,.149,chest,'cloth',.194)
      rod(b,x,foot.y,foot.z,x,ky+.05,knee,.104,leather,'cloth',.119)
      if(near){
        rod(b,x,foot.y,foot.z,x,foot.y+.145,foot.z+(knee-foot.z)*.31,.12,sock,'band')
        b.put('cloth',x,foot.y-.016,foot.z+.026,.181,.12,.229,ink)
      }
    }
    if(!near)continue
    b.put('stone',s*.184,headY+.01,nose+.117,.079,.092,.087,ink)
    b.put('stone',s*.111,headY-.227,nose+.506,.059,.064,.095,ink)
    rod(b,s*.173,headY+.142,nose-.027,s*.14,headY-.303,nose+.344,.038,ink)
    rod(b,s*.138,headY-.322,nose+.354,s*.14,headY-.067,nose+.422,.045,ink)
    b.put('band',s*.155,headY-.244,nose+.354,.091,.037,.091,brass,0,0,Math.PI/2)
    rod(b,s*.322,1.094+bob,.762,s*.284,1.675+bob,.454,.112,ink)
    rod(b,s*.322,1.13+bob,.764,s*.134,.968+bob,.731,.115,ink)
    b.put('band',s*.358,1.215+bob,.691,.123,.047,.123,brass,0,0,Math.PI/2)
    if(!free)rod(b,s*.442,1.095,.24,s*.357,1.231+bob,.68,.058,leather)
  }
  return {headY,nose}
}

function cabin(b,near){
  b.put('saloon',0,0,-1.348,1,1,1,0xffffff)
  box(b,0,.785,-.932,1.41,.154,3.1,leather)
  box(b,0,1.153,.091,1.158,.247,.57,wine)
  box(b,0,1.314,.104,1.198,.108,.585,ink)
  box(b,0,1.699,.069,.544,.654,.38,0x284554,-.084)
  b.put('cloth',0,2.138,.142,.32,.335,.359,0xf6ae77,Math.PI)
  b.put('band',0,2.31,.116,.509,.065,.515,ink)
  b.put('band',0,2.435,.117,.352,.213,.373,ink)
  if(!near)return
  b.put('band',0,2.371,.117,.363,.062,.382,0x983633)
  box(b,0,2.005,.166,.432,.088,.359,0xde4331)
  box(b,0,1.004,.591,1.153,.1,.253,iron)
  box(b,0,2.02,-2.381,.055,.751,.083,wine)
  box(b,0,2.307,-2.382,1.33,.137,.078,wine)
  box(b,0,1.094,-2.399,1.086,.41,.457,0x673733)
  box(b,0,1.29,-2.421,1.11,.086,.455,0x87402b)
  box(b,0,1.248,-2.67,.154,.111,.039,brass)
  box(b,0,.875,-2.474,1.284,.055,.459,iron)
  for(const s of sides){
    box(b,s*.334,1.124,-2.425,.068,.439,.481,ink)
    box(b,s*.574,2.019,-2.376,.174,.724,.084,0xb82838)
  }
  for(const s of sides){
    const side=s*.768
    box(b,side,1.44,-1.348,.049,.335,.696,wine)
    box(b,s*.806,1.545,-1.074,.054,.037,.146,brass)
    box(b,s*.815,.651,-.925,.334,.073,.786,ink)
    for(const z of [-2.271,-1.721,-.975,-.423]){
      box(b,side,2.012,z,.097,.76,.078,wine)
      box(b,s*.82,2.012,z,.018,.693,.023,brass)
    }
    for(const z of [-2.136,-.573])box(b,s*.757,2.017,z,.043,.712,.164,0xc33832,0,z<-1?-.16:.16)
    box(b,s*.76,2.298,-1.348,.081,.152,1.824,0x9e2d35)
    box(b,s*.866,1.781,-.277,.203,.295,.192,ink)
    b.put('glow',s*.875,1.776,-.262,.224,.214,.211,0xffd576)
    b.put('cloth',s*.871,1.963,-.276,.222,.092,.206,brass)
    rod(b,s*.136,1.462,.097,s*.173,1.433,.451,.198,iron,'band')
    rod(b,s*.173,1.43,.436,s*.193,1.107,.514,.173,ink,'band')
    box(b,s*.196,1.108,.567,.179,.12,.236,ink)
    rod(b,s*.295,1.909,.071,s*.324,1.63,.232,.166,0x284554,'band')
    rod(b,s*.324,1.63,.232,s*.216,1.697,.496,.152,0x284554,'band')
    b.put('band',s*.21,1.7,.506,.123,.13,.151,leather)
  }
}

function anchor(p,x,y,z){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  return [p.x+x*c+z*s,y,p.z-x*s+z*c]
}

export function drawCoach(b,o,near,time){
  const {pivot,yaw,loss,distance}=o
  const flight=loss&&runFree(o,time)
  const t=flight?.elapsed??0,team=flight?.horse??o.horse
  if(t>=coachLifetime)return
  const opacity=b.opacity
  const {cab,slide,kick}=coachSlide(o,t)
  const tip=loss?-loss.side*.24*slide:0
  if(loss)b.opacity=opacity*Math.min(1,(coachLifetime-t)/.97)
  b.transform=base.makeRotationY(yaw).setPosition(cab.x,0,cab.z)
  b.put('sandShadow',.18,.022,-.89,3.07,1,4.87,0x190f1d)
  const bounce=.011*Math.sin(distance*4.87)+kick*.47*Math.exp(-3*t)*Math.abs(Math.sin(t*cabRate))
  base.makeRotationZ(tip).setPosition(0,bounce-.18*slide,0)
  body.makeRotationY(yaw).setPosition(cab.x,0,cab.z)
  base.premultiply(body)
  cabin(b,near)
  for(const front of [false,true]){
    const r=front?.49:.685,angle=front?pivot.yaw:yaw
    const [x,,z]=anchor(cab,0,0,front?0:-1.92)
    base.makeRotationY(angle).setPosition(x,0,z)
    box(b,0,r,0,1.88,.11,.114,ink)
    if(front)box(b,0,.604,0,.332,.304,.401,iron)
    for(const s of sides){
      const loose=!front&&loss?.side===s
      const u=loose?wheelTravel(t):0
      const roll=u*u*1.47
      const height=loose?r*(Math.cos(roll)+.14*Math.sin(roll))+
        loss.force*Math.abs(Math.sin(wheelRate*t))*Math.exp(-2*t)*.85:r
      // Tilt the axle first. The free wheel still spins about that axle.
      if(loose){
        tilt.makeRotationZ(-s*roll).premultiply(turn.makeRotationY(u*s*.38))
        tilt.setPosition(s*(.921+u*2.72*loss.force),height,u*1.62*loss.force)
        b.transform=tilt.premultiply(base)
      }
      b.put('coachWheel',loose?0:s*.921,loose?0:r,0,r,r,r,0xffffff,0,
        (distance-.921*s*angle+(loose?u*2.81*loss.force:0))/r)
      b.transform=base
    }
  }
  if(loss)b.opacity=opacity*flight.fade
  b.transform=base.makeRotationY(team.yaw).setPosition(team.x,0,team.z)
  b.put('sandShadow',.1,.019,0,1.84,1,3.4,0x190f1d)
  const {headY,nose}=horse(b,flight?.d??distance,near,loss)
  b.transform=null
  b.opacity=opacity
  if(!loss)for(const s of sides){
    rod(b,...anchor(pivot,s*.667,.705,.138),...anchor(team,s*.442,1.095,.24),.068,0x98562b)
    if(near){
      const middle=anchor(team,s*.491,1.458,-.37)
      rod(b,...anchor(cab,s*.212,1.7+bounce,.503),...middle,.023,leather)
      rod(b,...middle,...anchor(team,s*.157,headY-.244,nose+.354),.023,leather)
    }
  }
}
