import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {driveMotor} from '../../../src/motorcar.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:0,y:0,age:1,yaw:0,v:20,game:26,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,1)
  const tile=world.at(0,0),model=tile.movers.find(o=>o.motor)
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.barrel=null
  }
  world.giants=[]
  function place(n=1){
    tile.movers=[]
    for(let i=0;i<n;i++){
      const o={...model,offset:n===1?7:2+i*4.5}
      driveMotor(o,0)
      tile.movers.push(o)
    }
    return tile.movers[0]
  }
  function start(mach,u=.24,h=0,side=1){
    const game=gameAtMach(mach),o=tile.movers[0]
    Object.assign(p,{game,v:pace(game,1).v,air:h,peak:0,fall:0,blocked:false,
      x:o.x+u,z:o.z+5*side,y:h,yaw:side===1?0:Math.PI})
  }
  function cross(kmh,u=.24,h=0,side=1){
    start(kmh/MACH_KMH,u,h,side)
    return move(0,-side,7,kmh)
  }
  function restart(mach=110,radius=8){
    start(mach)
    if(tile.movers.length>1)Object.assign(p,{x:0,z:-26})
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,start,cross,restart,p,tile,world,wave,motion,move}
}

export function scene(s,mode){
  const {place,start,cross,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let since=0
  function fresh(i,n){
    since=i
    return place(n)
  }
  return {seconds:16.5,frame(i){
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,d,l,w,b,...rest)=>{
        const key=b||k
        counts[key]=(counts[key]??0)+1
        hear(k,d,l,w,b,...rest)
      }
      fresh(i)
      if(!cross(54,0,2.4))throw Error('Roof clearance')
    }
    if([18,63,108,153].includes(i)){
      fresh(i)
      const key=i===63?'wheel':i===108?'canopy':i===153?'nudge':'shell'
      if(cross(i===153?55:54,0,i===108?1.55:0,i===63?-1:1)||
        !s.carKnocks.previous.has(s.motor[key]))throw Error('Missing '+key)
    }
    if(i===216||i===300||i===465){
      fresh(i)
      if(!cross(i===216?110:i===300?165:550))throw Error('Direct impact')
    }
    if(i===378){
      if(!tile.movers[0].tipped||!cross(275))throw Error('Strike after parking')
    }
    if(i===564||i===642){
      fresh(i)
      start(i===564?.85:1.1,i===564?4:-4)
    }
    if(i>=564&&i<584||i===642)moved=1
    if(i===738||i===852){
      fresh(i,i===738?1:8)
      restart(110,i===738?8:30)
      if(running)s.pushOff(1,1)
    }
    world.moveTraffic(p,(i-since)/60)
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===966){
      console.log('Touring car',JSON.stringify(counts))
      if(counts.motorSkid!==2||counts.motorSideDrop!==1||counts.motorSway!==1||
        counts.motorcar!==10||counts.motorDrop!==12||!tile.movers.every(o=>o.hit)||
        s.cascades.groups.get('car')?.next!==3)throw Error('Changed motorcar events')
    }
    p.running=running&&i<954
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
