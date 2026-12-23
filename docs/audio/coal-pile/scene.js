import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:0,y:0,age:1,yaw:0,v:20,game:26,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,1)
  const tile=world.at(0,0),model=tile.coalPile
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.coalPile=t.barrel=t.waterTower=t.boiler=null
  }
  world.giants=[]
  function place(n=1,front=model.front){
    tile.objects=[]
    for(let i=0;i<n;i++){
      const o={...model,front,yaw:front===1?0:Math.PI,z:-12.47*front}
      if(n>1){
        o.x=15*Math.sin(2*Math.PI*i/n)
        o.z=15*Math.cos(2*Math.PI*i/n)
      }
      tile.objects.push(o)
    }
    return tile.coalPile=tile.objects[0]
  }
  function start(mach,h=0){
    const game=gameAtMach(mach),o=tile.coalPile
    Object.assign(p,{game,v:pace(game,1).v,air:h,peak:0,fall:0,blocked:false,
      x:o.x,z:o.z,y:h,yaw:o.yaw})
  }
  function cross(kmh,u,h=0,side=1,length=8){
    start(kmh/MACH_KMH,h)
    const o=tile.coalPile
    if(!side){
      p.x+=u*o.front
      p.z+=4*o.front
      return move(0,-o.front,length,kmh)
    }
    p.x-=4*side*o.front
    p.z+=u*o.front
    p.yaw=side*o.front*Math.PI/2
    return move(side*o.front,0,length,kmh)
  }
  function pass(mach,h=0,u=0){
    start(mach,h)
    p.yaw=Math.PI/2
    p.x+=u*tile.coalPile.front
    p.z=0
  }
  function restart(mach=110,radius=3,lip=false){
    start(mach)
    if(tile.objects.length>1)Object.assign(p,{x:0,z:0})
    else if(lip){
      p.x-=.6*tile.coalPile.front
      p.z+=3*tile.coalPile.front
    }
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,start,cross,pass,restart,p,tile,world,wave,motion,move}
}

export const stops=[
  ['pileLoose',54,1.78],['pileSpade',54,1.5,0,0],
  ['pileCrest',109,-.45,1.64],['pileCore',219,-.5,.93],
  ['pileBoard',219,-.45],['pileCap',219,-1.46],
]

export function scene(s,mode){
  const {place,pass,cross,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place()
  return {seconds:28,frame(i){
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,...args)=>{
        counts[k]=(counts[k]??0)+1
        hear(k,...args)
      }
      if(!cross(50,0,2.4))throw Error('Blocked overhead')
    }
    const j=i-18
    if(j>=0&&j<252&&j%42===0){
      const [key,...args]=stops[j/42]
      if(cross(...args)||!s.contactVoice.previous.has(s.pile[key]))throw Error('Missing '+key)
    }
    if(i===279&&(!cross(55,1.78,0,1,3.4)||o.stripped!==1))throw Error('Missing left slope')
    if(i===363&&(!cross(55,1.5,0,0,2.42)||o.stripped!==3))throw Error('Missing spade')
    if(i===459&&(!cross(110,-.45,1.64)||o.stripped!==7))throw Error('Missing crown')
    if(i===555&&(!cross(220,-.45)||!o.hit))throw Error('Missing bank')
    if(i===675){
      o=place(1,1)
      if(!cross(220,0)||!o.hit)throw Error('Missing full bank')
    }
    if(i===792){
      o=place()
      if(cross(140,0)||o.stripped!==1)throw Error('Unblocked bank')
    }
    if(i===837&&(!cross(220,0)||!o.hit))throw Error('Missing follow-up')
    if(i===963||i===1047||i===1140||i===1272){
      if(i===963||i===1272)o=place()
      pass(i===963?1.1:i===1047?1.32:1.76)
      moved=1
    }
    if(i===1404||i===1533){
      place(i===1404?1:8)
      restart(110,i===1404?3:23)
      if(running)s.pushOff(1,1)
    }
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===1665){
      console.log('Coal pile',JSON.stringify(counts))
      const lumps=counts.pileChipDrop+counts.pileSmallDrop
      if(counts.pileScatter!==4||counts.pileSlide!==1||counts.pileBreak!==3||
        counts.pileStrip!==1||counts.pileShear!==1||counts.coalPile!==11||
        counts.pileRake!==14||counts.pileSpadeDrop!==14||counts.pileSpadeSettleDrop!==14||
        counts.pileBoardDrop!==336||counts.pileCapDrop!==336||lumps!==1036||counts.pileSkipDrop!==1036||
        !tile.objects.every(t=>t.hit)||s.cascades.groups.get('rock')?.next!==3)throw Error('Changed pile events')
    }
    p.running=running&&i<1614
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
