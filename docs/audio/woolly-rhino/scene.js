import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {rhinoBounds} from '../../../src/woolly-rhino.js'
import {directKmh,landLiftMach} from '../../../src/impact-speed.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:-71.27,z:-101.49,y:0,age:3,yaw:0,v:50,game:111,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,3)
  const tile=world.at(p.x,p.z),model=tile.movers.find(o=>o.type==='woollyRhino')
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.objects=[];t.vegetation=[];t.peaks=[];t.movers=[];t.fringe=[]
    t.floe=t.icicles=null
  }
  world.giants=[]
  function place(n=1){
    for(const t of world.tiles.values())t.movers.length=0
    for(let i=0;i<n;i++){
      const x=model.x+(n>1?(i%4-1.5)*10:0),z=model.z-12*Math.floor(i/4)
      const o={...model,x,z,y:world.height(x,z),yaw:0,phase:1.6,stride:.12}
      rhinoBounds(o)
      tile.movers.push(o)
    }
    return tile.movers[0]
  }
  function start(mach,dx=-5,dz=16,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,3).v,x:model.x+dx,z:model.z+dz,y,air:y,yaw:0,peak:0,fall:0,blocked:false})
  }
  function cross(o,kmh,front=false,y=0,offset=0){
    start(kmh/MACH_KMH,o.x-model.x+(front?offset:8),o.z-model.z+(front?-9:offset),y)
    p.yaw=front?Math.PI:-Math.PI/2
    return move(front?0:-1,front?1:0,15,kmh)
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
  let o=place()
  const threshold=directKmh(o),mach=landLiftMach(o)
  return {seconds:16.5,frame(i){
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(kind,d,side,w,bank,source)=>{
        counts[kind]=(counts[kind]??0)+1
        if(bank==='rhinoHorn')counts.horns=(counts.horns??0)+1
        hear(kind,d,side,w,bank,source)
      }
    }
    if(i===4&&(!cross(o,1350,true,o.h+1)||o.hit))throw Error('High pass hit')
    if(i===20||i===101||i===186||i===282){
      o=place()
      const fast=i>=186
      if(cross(o,threshold-(fast?0:1),i===101||i===282)!==fast)throw Error('Changed contact')
    }
    if(i===52||i===133)p.blocked=false
    let moved=0
    if(i===381||i===479||i===568||i===581){
      if(i!==581)o=place()
      else if(!o.alert)throw Error('Missing interrupted warning')
      start(i===479?mach:i===581?4:1.1,i>=568?6:-5)
      moved=1
    }
    if(i===705){
      o=place()
      restart()
      if(running)s.pushOff(1,3)
    }
    if(i===841){
      o=place(8)
      start(10,0,11)
      moved=1
    }
    world.moveTraffic(p,wave.time)
    wave.update(world,p,1/60,moved,i>=479&&i<568,s.onPressureBreak)
    if(i===963){
      console.log('Rhino',threshold,mach,JSON.stringify(counts))
      if(counts.woollyRhinoHit!==2||counts.horns!==1||counts.rhinoStampDrop!==3||
         counts.woollyRhinoAlert!==2||counts.woollyRhino!==11||
         counts.woollyRhinoSlide+counts.woollyRhinoLand!==13||
         s.cascades.groups.get('woollyRhino')?.next!==3||s.cascades.groups.get('woollyRhinoLand')?.next!==3)
        throw Error('Changed sounds')
    }
    p.running=running&&i<945
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
