import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {pipeX} from '../../../src/water-tower.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:0,y:0,age:1,yaw:0,v:20,game:26,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,1)
  const tile=world.at(0,0),model=tile.waterTower
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.barrel=t.waterTower=null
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
    return tile.waterTower=tile.objects[0]
  }
  function start(mach,u=0,h=0){
    const game=gameAtMach(mach),o=tile.waterTower
    Object.assign(p,{game,v:pace(game,1).v,air:h,peak:0,fall:0,blocked:false,
      x:o.x+u*o.front,z:o.z+4.5*o.front,y:h,yaw:o.yaw})
  }
  function cross(kmh,u=0,h=0,d=4.55){
    start(kmh/MACH_KMH,u,h)
    return move(0,-tile.waterTower.front,d,kmh)
  }
  function pass(mach,h=0){
    start(mach,0,h)
    p.yaw=Math.PI/2
    p.z=0
  }
  function restart(mach=110,radius=3){
    start(mach)
    if(tile.objects.length>1)Object.assign(p,{x:0,z:0})
    else p.z=tile.waterTower.z
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,start,cross,pass,restart,p,tile,world,wave,motion,move}
}

export const stops=[
  ['tankPipe',109,pipeX,0],['tankLeg',439,1.61,0],
  ['tankShell',879,0,9],['tankRoof',879,0,11.5],
]

export function scene(s,mode){
  const {place,pass,cross,restart,p,tile,world,wave,motion}=fixture(s)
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
      if(!cross(880,0,0,7))throw Error('Blocked open centre')
    }
    const j=i-18
    if(j>=0&&j<180&&j%45===0){
      o=place()
      const [key,kmh,x,h]=stops[j/45]
      if(cross(kmh,x,h)||!s.contactVoice.previous.has(s.tank[key]))throw Error('Missing '+key)
    }
    if(i===201){
      o=place()
      if(!cross(110,pipeX)||!o.leak)throw Error('Missing leak')
    }
    if(i===507){
      if(!cross(880,0,9)||!o.hit||o.fall.water>.34)throw Error('Missing drained collapse')
    }
    if(i===678){
      o=place()
      if(!cross(440,1.61)||!o.broken||o.hit)throw Error('Missing first leg')
    }
    if(i===753&&(!cross(440,-1.61)||!o.hit))throw Error('Missing second leg')
    if(i===936||i===1014||i===1083){
      if(i===936)o=place()
      pass(i===936?1.1:i===1014?2.75:5.5)
      moved=1
    }
    if(i===1263){
      o=place(1,-1)
      pass(5.5)
      moved=1
    }
    if(i===1434||i===1584){
      place(i===1434?1:8)
      restart(110,i===1434?3:23)
      if(running)s.pushOff(1,1)
    }
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===1725){
      console.log('Water tower',JSON.stringify(counts))
      if(counts.tankSplit!==1||counts.tankSnap!==1||counts.tankHit!==2||
        counts.tankVent!==1||counts.tankFold!==1||counts.waterTower!==11||
        counts.tankPipeDrop!==2||counts.tankLegDrop!==2||counts.tankSurge!==13||
        counts.tankDeckDrop!==13||counts.tankCapDrop!==13||counts.tankStaveDrop!==312||
        !tile.objects.every(t=>t.hit)||s.cascades.groups.get('collapse')?.next!==3)throw Error('Changed tower events')
    }
    p.running=running&&i<1704
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
