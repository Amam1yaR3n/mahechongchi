import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {driveOxCart} from '../../../src/ox-cart.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:0,y:0,age:2,yaw:0,v:20,game:26,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,2)
  const tile=world.at(0,0),model=tile.movers.find(o=>o.type==='oxCart')
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.barrel=null
  }
  world.giants=[]
  function place(n=1,dist=28){
    tile.movers=[]
    for(let i=0;i<n;i++){
      const o={...model,offset:dist-wave.time*model.speed+i*7.5}
      driveOxCart(o,wave.time)
      tile.movers.push(o)
    }
    return tile.movers[0]
  }
  function start(mach,u=0,h=0,side=1){
    const game=gameAtMach(mach),{axle}=tile.movers[0]
    Object.assign(p,{game,v:pace(game,2).v,air:h,peak:0,fall:0,blocked:false,
      x:axle.x+u,z:axle.z+4*side,y:h,yaw:side===1?0:Math.PI})
  }
  function cross(kmh,u=0,h=0,side=1){
    start(kmh/MACH_KMH,u,h,side)
    return move(0,-side,7,kmh)
  }
  function restart(mach=110,radius=7){
    start(mach)
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,start,cross,restart,p,tile,world,wave,motion,move}
}

export const stops=[
  ['oxBed',-1.25,0],['oxWheel',0,0],['oxLoad',0,1.86],['oxShaft',2.32,0],
  ['oxHide',2.95,1.68],['oxHead',4.98,0],['oxHorn',4.43,0],['oxYoke',3.86,0],
]

export function scene(s,mode){
  const {place,start,cross,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place()
  return {seconds:27,frame(i){
    world.moveTraffic(p,wave.time)
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,d,l,w,b,...rest)=>{
        const key=k==='carDrop'||k==='groundDrop'?b:k
        counts[key]=(counts[key]??0)+1
        hear(k,d,l,w,b,...rest)
      }
      if(!cross(330,0,2.5)||o.hit)throw Error('Load clearance')
    }
    const j=i-18
    if(j>=0&&j<336){
      if(j%42===0){
        const [key,u,h]=stops[j/42]
        if(cross(164,u,h)||!s.contactVoice.previous.has(s.ox[key]))throw Error('Missing '+key)
      }
      if(j%42===20)p.blocked=false
    }
    if(i===366){
      if(!cross(165,0,1.86)||!o.spill||o.hit)throw Error('Load did not slide')
    }
    if(i===456&&(!cross(330,0)||!o.hit))throw Error('Empty cart')
    if(i===636){
      o=place()
      if(cross(165)||!o.spill||o.hit)throw Error('Wheel did not stop runner')
    }
    if(i===664)p.blocked=false
    if(i===726){
      o=place()
      if(!cross(330,2.32,0,-1)||!o.hit)throw Error('Loaded cart')
    }
    if(i===906||i===996||i===1176){
      if(i!==996)o=place()
      start(i===906?1.1:1.65)
      moved=1
    }
    if(i===1356||i===1446){
      o=i===1356?place():place(8,10)
      if(i===1356)restart()
      else{
        start(110)
        p.x=0
        wave.pushOff(world,p,p,36,1)
      }
      if(running)s.pushOff(1,2)
    }
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===1610){
      console.log('Ox',JSON.stringify(counts))
      if(counts.oxCart!==11||counts.oxGust!==1||counts.oxCall!==13||counts.oxSlide!==11||
        counts.oxBundleDrop!==70||counts.oxWheelDrop!==52||counts.oxShaftDrop!==13||
        !tile.movers.every(a=>a.hit)||s.cascades.groups.get('timber')?.next!==3)throw Error('Changed ox events')
    }
    p.running=running&&i<1584
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
