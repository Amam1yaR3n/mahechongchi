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
  const tile=world.at(0,0),model=tile.granary
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.granary=t.stoneLantern=t.paifang=t.stall=t.barrel=t.waterTower=t.boiler=null
  }
  world.giants=[]
  function place(n=1,front=1){
    tile.objects=[]
    for(let i=0;i<n;i++){
      const o={...model,front,yaw:front===1?0:Math.PI,z:-Math.abs(model.z)*front}
      if(n>1){
        o.x=22*Math.sin(2*Math.PI*i/n)
        o.z=22*Math.cos(2*Math.PI*i/n)
      }
      tile.objects.push(o)
    }
    return tile.granary=tile.objects[0]
  }
  function start(mach,u,h,side=1){
    const game=gameAtMach(mach),o=tile.granary
    Object.assign(p,{game,v:pace(game,2).v,air:h,peak:0,fall:0,blocked:false,
      x:o.x+u*o.front,z:o.z,y:h,yaw:o.yaw+(side<0?Math.PI:0)})
    return o.front*side
  }
  function cross(kmh,u=0,h=0,side=1,from=8,length=14){
    const sign=start(kmh/MACH_KMH,u,h,side)
    p.z+=from*sign
    return move(0,-sign,length,kmh)
  }
  function skim(kmh,h=6.2,z=5.31){
    const sign=start(kmh/MACH_KMH,-7,h)
    p.yaw+=Math.PI/2
    p.z+=z*sign
    return move(sign,0,14,kmh)
  }
  function pass(mach,u=8,h=0){
    const sign=start(mach,u,h)
    p.z+=14*sign
  }
  function restart(mach=110,radius=5){
    start(mach,0,0)
    if(tile.objects.length>1)Object.assign(p,{x:0,z:0})
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,cross,skim,pass,restart,p,tile,world,wave,motion}
}

export const stops=[
  ['storeGate',134],['storePost',549,1.81],['storeFloor',549,0,1,-1],
  ['storeWall',549,2.7,4],['storeSign',549,0,4.8],['storeSpout',549,1.43,1],
  ['storeStraw',219,0,8],['storeKnot',219,0,10.75],
]
export const grainStop=['storeFill',549,0,6.9,1,3.8,3.6]

export function scene(s,mode){
  const {place,cross,skim,pass,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place()
  return {seconds:38.5,frame(i){
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,...args)=>{
        counts[k]=(counts[k]??0)+1
        hear(k,...args)
      }
      if(!skim(550,0,0)||!cross(550,0,11.3))throw Error('Clearance')
    }
    if(i>=18&&i<330&&(i-18)%39===0||i===483){
      const [key,...args]=i===483?grainStop:stops[(i-18)/39]
      if(cross(...args)||!s.contactVoice.previous.has(s.store[key]))throw Error('Missing '+key)
    }
    if(i<330&&i%39===38||[383,505,1020,1162].includes(i)){
      p.blocked=false
      p.y=p.air=0
    }
    if(i===348&&(!skim(220)||o.stripped!==2))throw Error('Roof skim')
    if(i===531&&(!cross(135,0,0,1,8,3)||o.stripped!==3))throw Error('Hatch')
    if(i===681&&(!cross(550,1.81)||!o.hit))throw Error('Bare body')
    if(i===822){
      o=place(1,-1)
      if(!cross(135,0,0,1,8,3))throw Error('Overlapping spill')
    }
    if(i===873&&(!cross(550,1.81)||!o.hit))throw Error('Following collapse')
    if(i===1002){
      o=place()
      if(cross(135,0,1)||o.stripped!==1)throw Error('Spout stop')
    }
    if(i===1140){
      o=place()
      if(!cross(550,2.7,4)||!o.hit)throw Error('Whole bin')
    }
    if([1278,1422,1548,1686,1842].includes(i)){
      if(i===1278||i>=1686)o=place()
      pass(i===1278?1.1:i===1422||i===1686?1.65:3.3,i===1686?-8:8)
      moved=1
    }
    if(i===1980||i===2148){
      place(i===1980?1:8)
      restart(110,i===1980?5:32)
      if(running)s.pushOff(1,2)
    }
    wave.update(world,p,1/60,moved,i>=1842&&i<1980,s.onPressureBreak)
    if(i===2290){
      console.log('Granary',JSON.stringify(counts),s.cascades.groups.get('timberCollapse')?.next)
      if(counts.storePull!==3||counts.storeUnlatch!==1||counts.storeStrip!==1||counts.storeBillow!==2||
        counts.storeBreak!==3||counts.granary!==11||counts.storeGateDrop!==32||counts.storePostDrop!==224||
        counts.storeSignDrop!==28||counts.storeSpoutDrop!==28||counts.storeKnotDrop!==30||
        counts.storeFloorDrop!==168||counts.storeWallDrop!==168||counts.storeStrawDrop!==180||
        !counts.storePour||!counts.storeSpill||!tile.objects.every(t=>t.hit)||
        s.cascades.groups.get('timberCollapse')?.next!==3)throw Error('Changed granary events')
    }
    p.running=running&&i<2268
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
