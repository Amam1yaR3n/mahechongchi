import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {driveWagon} from '../../../src/coal-wagon.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:0,y:0,age:1,yaw:0,v:20,game:26,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,1)
  const tile=world.at(0,0),model=tile.movers.find(o=>o.type==='coalWagon')
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.barrel=null
  }
  world.giants=[]
  function place(n=1){
    tile.movers=[]
    for(let i=0;i<n;i++){
      const o={...model,x:n===1?model.x:(i%2?1:-1)*6.75,phase:n===1?model.phase:-.84+Math.floor(i/2)*.56}
      driveWagon(o,0)
      tile.movers.push(o)
    }
    return tile.movers[0]
  }
  function start(mach,u=0,h=0,side=1){
    const game=gameAtMach(mach),o=tile.movers[0]
    Object.assign(p,{game,v:pace(game,1).v,air:h,peak:0,fall:0,blocked:false,
      x:o.x+u,z:o.z+5*side,y:h,yaw:side===1?0:Math.PI})
  }
  function cross(kmh,u=0,h=0,side=1){
    start(kmh/MACH_KMH,u,h,side)
    return move(0,-side,7,kmh)
  }
  function restart(mach=110,radius=8){
    start(mach)
    if(tile.movers.length>1)Object.assign(p,{x:0,z:31})
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,start,cross,restart,p,tile,world,wave,motion,move}
}

export const stops=[
  ['wagonBuffer',0,0],['wagonPivot',0,1],['wagonHopper',.61,1.11],['wagonLoad',0,2.24],
]

export function scene(s,mode){
  const {place,start,cross,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let since=0
  function fresh(i,n){
    since=i
    return place(n)
  }
  return {seconds:23.75,frame(i){
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,d,l,w,b,...rest)=>{
        const key=b||k
        counts[key]=(counts[key]??0)+1
        hear(k,d,l,w,b,...rest)
      }
      fresh(i)
      if(!cross(660,0,3))throw Error('Miss above load')
    }
    const j=i-18
    if(j>=0&&j<180&&j%45===0){
      fresh(i)
      const [key,x,h]=stops[j/45]
      if(cross(219,x,h)||!s.carKnocks.previous.has(s.wagon[key]))throw Error('Missing '+key)
    }
    if(i===204){
      fresh(i)
      if(cross(220)||!p.blocked)throw Error('Missing buffer stop')
    }
    if(i===336&&(cross(659,.61,1.11)||!s.carKnocks.previous.has(s.wagon.wagonHollow)))
      throw Error('Empty wall')
    if(i===390||i===684){
      fresh(i)
      if(!cross(220,0,2.24)||!tile.movers[0].spill)throw Error('Load sweep')
    }
    if(i===534||i===712){
      if(i===534)fresh(i)
      if(!cross(660)||!tile.movers[0].hit)throw Error('Derail')
    }
    if(i===858||i===996){
      fresh(i)
      start(i===858?1.65:3.3,i===858?4:-4)
      moved=1
    }
    if(i===1134||i===1254){
      fresh(i,i===1134?1:8)
      restart(110,i===1134?8:18)
      if(running)s.pushOff(1,1)
    }
    world.moveTraffic(p,(i-since)/60)
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===1404){
      console.log('Wagon',JSON.stringify(counts))
      if(counts.wagonTip!==1||counts.wagonSweep!==2||counts.wagonFan!==1||
        counts.coalWagon!==10||counts.wagonPour!==15||counts.wagonLatchDrop!==3||
        counts.coalDrop!==645||counts.coalBounceDrop!==645||counts.wagonCrashDrop!==12||counts.wagonSettleDrop!==12||
        !tile.movers.every(o=>o.hit)||s.cascades.groups.get('car')?.next!==3)throw Error('Changed coal wagon cues')
    }
    p.running=running&&i<1344
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
