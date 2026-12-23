import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {leverX,stackX,ventX} from '../../../src/boiler.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:0,y:0,age:1,yaw:0,v:20,game:26,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,1)
  const tile=world.at(0,0),model=tile.boiler
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.barrel=t.waterTower=t.boiler=null
  }
  world.giants=[]
  function place(n=1,front=1){
    tile.objects=[]
    for(let i=0;i<n;i++){
      const o={...model,front,yaw:front===1?0:Math.PI}
      if(n>1){
        o.x=15*Math.sin(2*Math.PI*i/n)
        o.z=15*Math.cos(2*Math.PI*i/n)
      }
      tile.objects.push(o)
    }
    return tile.boiler=tile.objects[0]
  }
  function start(mach,u=0,h=0){
    const game=gameAtMach(mach),o=tile.boiler
    Object.assign(p,{game,v:pace(game,1).v,air:h,peak:0,fall:0,blocked:false,
      x:o.x+u*o.front,z:o.z+4.5*o.front,y:h,yaw:o.yaw})
  }
  function cross(kmh,u=0,h=0){
    start(kmh/MACH_KMH,u==='end'?0:u,h)
    const o=tile.boiler
    if(u==='end'){
      p.x=o.x+4*o.front
      p.z=o.z
      return move(-o.front,0,5,kmh)
    }
    return move(0,-o.front,5,kmh)
  }
  function skim(kmh){
    start(kmh,-4)
    const o=tile.boiler
    p.z=o.z+1.872*o.front
    return move(o.front,0,8,kmh)
  }
  function pass(mach,h=0){
    start(mach,0,h)
    p.yaw=Math.PI/2
    p.z=0
  }
  function restart(mach=110,radius=3){
    start(mach)
    if(tile.objects.length>1)Object.assign(p,{x:0,z:0})
    else p.z=tile.boiler.z
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,start,cross,skim,pass,restart,p,tile,world,wave,motion,move}
}

export const stops=[
  ['boilerWheel',leverX,0],['boilerBody',0,0],['boilerHatch','end',0],
  ['boilerFlue',stackX,4.43],['boilerValve',ventX,3.2],
  ['boilerDial',leverX,3.42],['boilerPipe',leverX,2],
]

export function scene(s,mode){
  const {place,pass,cross,skim,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place()
  return {seconds:29,frame(i){
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,...args)=>{
        counts[k]=(counts[k]??0)+1
        hear(k,...args)
      }
      if(!cross(50,0,3.91))throw Error('Blocked gap')
    }
    const j=i-18
    if(j>=0&&j<294&&j%42===0){
      o=place()
      const [key,x,h]=stops[j/42]
      if(cross(134,x,h)||!s.contactVoice.previous.has(s.boiler[key]))throw Error('Missing '+key)
    }
    if(i===315){
      o=place()
      if(!skim(135)||!o.release)throw Error('Missing valve')
    }
    if(i===486&&(!cross(770)||o.wreck.pressure))throw Error('Expected empty vessel')
    if(i===639){
      o=place()
      if(!cross(770,'end')||o.wreck.pressure!==1)throw Error('Missing full vessel')
    }
    if(i===801){
      o=place()
      if(cross(135,leverX)||!o.release)throw Error('Missing pipe stop')
    }
    if(i===879&&(!cross(770,leverX)||Math.abs(o.wreck.pressure-.5)>.03))throw Error('Expected half pressure')
    if(i===1038||i===1098||i===1257){
      if(i!==1098)o=place()
      pass(i===1038?1.65:4.4)
      moved=1
    }
    if(i===1410||i===1560){
      place(i===1410?1:8)
      restart(110,i===1410?3:23)
      if(running)s.pushOff(1,1)
    }
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===1725){
      console.log('Boiler',JSON.stringify(counts))
      if(counts.boilerShear!==2||counts.boilerHit!==3||counts.boilerVentWave!==1||counts.boiler!==11||
        counts.boilerWheelDrop!==28||counts.boilerBrickDrop!==504||counts.boilerBodyDrop!==28||
        counts.boilerCover!==14||counts.boilerStack!==14||counts.boilerGauge!==14||
        !tile.objects.every(t=>t.hit)||s.cascades.groups.get('collapse')?.next!==3)throw Error('Changed boiler events')
    }
    p.running=running&&i<1680
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
