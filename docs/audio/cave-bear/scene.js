import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {bearBounds} from '../../../src/cave-bear.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {directKmh,landLiftMach} from '../../../src/impact-speed.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:-68.4,z:73.17,y:0,age:3,yaw:0,v:50,game:111,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,3)
  const tile=world.at(p.x,p.z),model=tile.movers.find(o=>o.type==='caveBear')
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.objects=[];t.vegetation=[];t.peaks=[];t.movers=[];t.fringe=[]
    t.floe=t.icicles=null
  }
  world.giants=[]
  function place(n=1,rear=0,phase=rear?2:5){
    for(const t of world.tiles.values())t.movers.length=0
    for(let i=0;i<n;i++){
      const x=model.x+(n>1?(i%4-1.5)*10:0),z=model.z-12*Math.floor(i/4)
      const o={...model,x,z,y:world.height(x,z),yaw:0,phase,rear,stride:.2}
      bearBounds(o)
      tile.movers.push(o)
    }
    return tile.movers[0]
  }
  function start(mach,dx=-5,dz=16,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,3).v,x:model.x+dx,z:model.z+dz,y,air:y,yaw:0,peak:0,fall:0,blocked:false})
  }
  function cross(o,kmh,z=0,y=1.7){
    start(kmh/MACH_KMH,o.x-model.x-8,o.z-model.z+z*o.size,y*o.size)
    p.yaw=Math.PI/2
    return move(1,0,15,kmh)
  }
  function restart(dx=15){
    start(110,dx,0)
    wave.pushOff(world,p,p,23,1)
  }
  return {world,wave,tile,model,p,motion,place,start,cross,restart}
}

export function scene(s,mode){
  const counts={},running=mode==='run'
  const {world,wave,p,place,start,cross,restart,motion}=fixture(s)
  let o=place(1,1)
  const threshold=directKmh(o),mach=landLiftMach(o)
  return {seconds:20.5,frame(i){
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(kind,d,side,w,bank,source)=>{
        counts[kind]=(counts[kind]??0)+1
        if(bank==='bearMuzzle'||bank==='bearPaw')counts[bank]=(counts[bank]??0)+1
        hear(kind,d,side,w,bank,source)
      }
      if(!cross(o,threshold,-1.48,0)||o.hit)throw Error('Contact under raised paw')
    }
    if(i===18||i===117||i===216||i===315||i===414||i===513){
      const fast=i>=315,paw=i===117||i===414,head=i===216||i===513
      o=place(1,fast&&paw?1:0)
      const z=paw?(fast?-1:-2):head?-3:0,y=paw?(fast?2.6:0):head?0:1.7
      if(cross(o,threshold-(fast?0:1),z,y)!==fast)throw Error('Contact at '+i)
    }
    if(i===56||i===155||i===254)p.blocked=false
    let moved=0
    if(i===612||i===721||i===816||i===833){
      if(i!==833)o=place(1,i===721?1:0)
      else if(!o.alert)throw Error('Missing interrupted warning')
      start(i===721?mach:i===833?4:1.1,i>=816?6:-5)
      moved=1
    }
    if(i===948){
      o=place(1,1)
      restart()
      if(running)s.pushOff(1,3)
    }
    if(i===1063){
      o=place(8)
      start(10,0,11)
      moved=1
    }
    world.moveTraffic(p,wave.time)
    wave.update(world,p,1/60,moved,i>=721&&i<816,s.onPressureBreak)
    if(i===1210){
      console.log('Cave bear',threshold,mach,JSON.stringify(counts))
      if(counts.caveBearHit!==3||counts.bearMuzzle!==1||counts.bearPaw!==1||
         counts.bearPawDrop!==4||counts.caveBearAlert!==2||counts.caveBear!==11||
         counts.caveBearLand!==1||counts.caveBearSlide!==13||s.cascades.groups.get('caveBear')?.next!==3||
         s.cascades.groups.get('caveBearLand')?.next!==3)throw Error('Changed sounds')
    }
    p.running=running&&i<1185
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
