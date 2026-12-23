import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:0,y:0,age:2,yaw:0,v:20,game:26,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,2)
  const tile=world.at(0,0),model=tile.stoneLantern
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.stoneLantern=t.paifang=t.stall=t.barrel=t.waterTower=t.boiler=null
  }
  world.giants=[]
  function place(n=1,sx=-1,sz=-1){
    tile.objects=[]
    for(let i=0;i<n;i++){
      const o={...model,x:Math.abs(model.x)*sx,z:Math.abs(model.z)*sz}
      if(n>1){
        o.x=15*Math.sin(2*Math.PI*i/n)
        o.z=15*Math.cos(2*Math.PI*i/n)
      }
      tile.objects.push(o)
    }
    return tile.stoneLantern=tile.objects[0]
  }
  function start(mach,u,h,side=1){
    const game=gameAtMach(mach),o=tile.stoneLantern
    Object.assign(p,{game,v:pace(game,2).v,air:h,peak:0,fall:0,blocked:false,
      x:o.x+u,z:o.z,y:h,yaw:side===1?0:Math.PI})
  }
  function cross(kmh,u=0,h=0,side=1,length=5){
    start(kmh/MACH_KMH,u,h,side)
    p.z+=3*side
    return move(0,-side,length,kmh)
  }
  function pass(mach,u=5,h=0){
    start(mach,u,h)
    p.z+=8
  }
  function restart(mach=110,radius=4,h=0){
    start(mach,0,h)
    p.z+=1.85
    if(tile.objects.length>1)Object.assign(p,{x:0,z:0})
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,cross,pass,restart,p,tile,world,wave,motion}
}

// Listen to the exposed surfaces in order as the same lamp loses height.
export const stops=[
  ['lanternCrown',134,.97],['lanternBud',134,0,2.27],
  ['lanternLotus',219,0],['lanternFrame',219,0,1.24],
  ['lanternStep',359,0],['lanternStem',359,0,.4],
]
export function scene(s,mode){
  const {place,cross,pass,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place()
  const times=[18,60,195,240,360,402]
  return {seconds:30,frame(i){
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,...args)=>{
        counts[k]=(counts[k]??0)+1
        hear(k,...args)
      }
      if(!cross(360,1.2)||!cross(360,0,2.66))throw Error('Blocked clearance')
    }
    const at=times.indexOf(i)
    if(at>=0){
      const [key,...args]=stops[at]
      if(cross(...args)||!s.contactVoice.previous.has(s.lantern[key]))throw Error('Missing '+key)
    }
    if(times.includes(i-22)||[320,546,636].includes(i)){
      p.blocked=false
      p.y=p.air=0
    }
    if(i===105&&(!cross(135,.97)||o.stripped!==1||!o.lit))throw Error('Cap')
    if(i===288&&(!cross(220,0,1.24)||o.stripped!==3||o.lit))throw Error('Cage')
    if(i===450&&(!cross(360)||!o.hit))throw Error('Pedestal')
    if(i===522){
      o=place()
      if(cross(135)||o.stripped!==1||!o.lit)throw Error('Lotus stop')
    }
    if(i===612&&(cross(220)||o.stripped!==3||o.lit))throw Error('Step stop')
    if(i===690&&(!cross(360)||!o.hit))throw Error('Step')
    if(i===768){
      o=place()
      if(!cross(220,.795)||o.stripped!==3||o.hit)throw Error('Sideswipe')
    }
    if(i===861){
      o=place(1,1,1)
      if(!cross(360,0,0,-1)||!o.hit)throw Error('Full lamp')
    }
    if([966,1032,1128,1215,1314,1416].includes(i)){
      if(i===966||i>=1215)o=place()
      pass(i===966?1.1:i===1032||i===1215?1.65:2.75,i===1215?-5:5)
      moved=1
    }
    if(i===1518||i===1662){
      place(i===1518?1:8)
      restart(110,i===1518?4:22)
      if(running)s.pushOff(1,2)
    }
    wave.update(world,p,1/60,moved,i>=1416&&i<1518,s.onPressureBreak)
    if(i===1780){
      console.log('Lantern',JSON.stringify(counts),s.cascades.groups.get('rock')?.next)
      if(counts.lanternSnuff!==4||counts.lanternPuff!==13||counts.lanternLift!==2||counts.lanternShear!==3||
        counts.lanternBreak!==3||counts.lanternGust!==2||counts.stoneLantern!==12||
        counts.lanternStepDrop!==30||counts.lanternStemDrop!==30||counts.lanternLotusDrop!==32||
        counts.lanternFrameDrop!==16||counts.lanternSettleDrop!==16||counts.lanternCrownDrop!==34||
        counts.lanternBudDrop!==34||!tile.objects.every(t=>t.hit)||s.cascades.groups.get('rock')?.next!==3)
        throw Error('Changed lantern events')
    }
    p.running=running&&i<1758
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
