import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {directKmh,landLiftMach} from '../../../src/impact-speed.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:-86.77,y:0,z:-3.95,age:3,yaw:0,v:43,game:87,peak:0,fall:0,air:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,3)
  const tile=world.at(p.x,p.z),model=tile.movers.find(o=>o.type==='saberCat')
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.objects=[];t.vegetation=[];t.peaks=[];t.movers=[];t.fringe=[]
    t.floe=t.icicles=null
  }
  world.giants=[]
  function place(dense=false){
    for(const t of world.tiles.values())t.movers.length=0
    if(dense){
      for(const dx of [-12,-4,4,12])for(const dz of [0,-10]){
        const x=model.x+dx,z=model.z+dz
        tile.movers.push({...model,x,z,y:world.height(x,z)})
      }
    }else tile.movers.push({...model})
    return tile.movers[0]
  }
  function start(mach,dx=-5,dz=16,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,3).v,x:model.x+dx,z:model.z+dz,y,air:y,yaw:0,peak:0,fall:0,blocked:false})
  }
  function cross(o,kmh,y=0){
    start(kmh/MACH_KMH,o.x-model.x+5,o.z-model.z-.12,y)
    p.yaw=-Math.PI/2
    return move(-1,0,9,kmh)
  }
  function restart(dx=12){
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
  return {seconds:14,frame(i){
    if(i===0){
      const hear=s.onPressureBreak
      s.onPressureBreak=(kind,...args)=>{
        counts[kind]=(counts[kind]??0)+1
        hear(kind,...args)
      }
    }
    let moved=0
    if(i===4&&(!cross(o,720,o.h+1)||o.hit))throw Error('High pass hit')
    if(i===22&&cross(o,threshold-1))throw Error('Missing stop')
    if(i===45)p.blocked=false
    if(i===99&&(!cross(o,threshold)||!o.flight?.direct))throw Error('Missing contact')
    if(i===199){
      o=place()
      start(1.1)
      moved=1
    }
    if(i===293){
      start(mach)
      moved=1
    }
    if(i===399){
      o=place()
      start(1.1,6)
      moved=1
    }
    if(i===412){
      if(!o.alert)throw Error('Missing growl')
      start(2.4,6)
      moved=1
    }
    if(i===524){
      o=place()
      restart()
      if(running)s.pushOff(1,3)
    }
    if(i===669){
      o=place(true)
      start(10,0,9)
      moved=1
    }
    world.moveTraffic(p,wave.time)
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===816){
      console.log('Cat events',threshold,mach,JSON.stringify(counts))
      if(counts.saberCatHit!==1||counts.saberCatAlert!==2||counts.saberCat!==11||counts.saberCatLand!==12||
        s.cascades.groups.get('saberCat')?.next!==3||s.cascades.groups.get('saberCatLand')?.next!==3)
        throw Error('Unexpected contacts')
    }
    p.running=running&&i<792
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
