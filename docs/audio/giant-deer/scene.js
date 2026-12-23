import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {directKmh,landLiftMach} from '../../../src/impact-speed.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:-109.69,z:-211.66,y:0,age:3,yaw:0,v:50,game:111,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,3)
  const tile=world.at(p.x,p.z),model=tile.movers.find(o=>o.type==='giantDeer')
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.objects=[];t.vegetation=[];t.peaks=[];t.movers=[];t.fringe=[]
    t.floe=t.icicles=null
  }
  world.giants=[]
  function place(n=1,phase=0){
    for(const t of world.tiles.values())t.movers.length=0
    for(let i=0;i<n;i++){
      const x=model.x+(n>1?(i%4-1.5)*10:0),z=model.z-12*Math.floor(i/4)
      tile.movers.push({...model,x,z,y:world.height(x,z),yaw:0,phase,stride:.05})
    }
    return tile.movers[0]
  }
  function start(mach,dx=-5,dz=16,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,3).v,x:model.x+dx,z:model.z+dz,y,air:y,yaw:0,peak:0,fall:0,blocked:false})
  }
  function cross(o,kmh,x=0,y=0){
    start(kmh/MACH_KMH,o.x-model.x+x*o.size,o.z-model.z-8,y*o.size)
    p.yaw=Math.PI
    return move(0,1,15,kmh)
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
  return {seconds:19,frame(i){
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(kind,d,side,w,bank,source)=>{
        counts[kind]=(counts[kind]??0)+1
        if(bank==='deerTine'||bank==='deerRack')counts[bank]=(counts[bank]??0)+1
        hear(kind,d,side,w,bank,source)
      }
    }
    if(!i&&(!cross(o,threshold,2.3,5.7)||o.hit))throw Error('Hit in empty fork')
    if(i===20||i===103||i===186||i===269||i===369||i===469){
      o=place()
      const fast=i>=269,branch=i===103||i===369,tip=i===186||i===469
      if(cross(o,threshold-(fast?0:1),branch||tip?1.85:0,tip?5.7:branch?3.8:0)!==fast)
        throw Error('Changed direct contact at '+i)
    }
    if(i===53||i===136||i===219)p.blocked=false
    let moved=0
    if(i===569||i===658||i===753||i===766){
      if(i!==766)o=place(1,5)
      else if(!o.alert)throw Error('Missing interrupted warning')
      start(i===658?mach:i===766?4:1.1,i>=753?6:-5)
      moved=1
    }
    if(i===876){
      o=place()
      restart()
      if(running)s.pushOff(1,3)
    }
    if(i===995){
      o=place(8)
      start(10,0,11)
      moved=1
    }
    world.moveTraffic(p,wave.time)
    wave.update(world,p,1/60,moved,i>=658&&i<753,s.onPressureBreak)
    if(i===1120){
      console.log('Giant deer',threshold,mach,JSON.stringify(counts))
      if(counts.giantDeerHit!==3||counts.deerTine!==1||counts.deerRack!==1||
         counts.deerHoofDrop!==6||counts.deerPairDrop!==1||counts.giantDeerAlert!==2||counts.giantDeer!==11||
         counts.giantDeerLand!==14||s.cascades.groups.get('giantDeer')?.next!==3||
         s.cascades.groups.get('giantDeerLand')?.next!==3)throw Error('Changed sounds')
    }
    p.running=running&&i<1100
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
