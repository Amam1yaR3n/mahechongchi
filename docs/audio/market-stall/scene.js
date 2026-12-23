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
  const tile=world.at(0,0),model=tile.stall
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.stall=t.barrel=t.waterTower=t.boiler=null
  }
  world.giants=[]
  function place(n=1,front=model.front){
    tile.objects=[]
    for(let i=0;i<n;i++){
      const o={...model,front,yaw:front===1?0:Math.PI,z:-12.18*front}
      if(n>1){
        o.x=15*Math.sin(2*Math.PI*i/n)
        o.z=15*Math.cos(2*Math.PI*i/n)
      }
      tile.objects.push(o)
    }
    return tile.stall=tile.objects[0]
  }
  function start(mach,h=0){
    const game=gameAtMach(mach),o=tile.stall
    Object.assign(p,{game,v:pace(game,2).v,air:h,peak:0,fall:0,blocked:false,
      x:o.x,z:o.z,y:h,yaw:o.yaw})
  }
  function cross(kmh,u,h=0,side=1,length=8){
    start(kmh/MACH_KMH,h)
    const o=tile.stall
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
    p.yaw=tile.stall.yaw
    p.x+=u*tile.stall.front
    p.z=0
  }
  function restart(mach=110,radius=3,lip=false){
    start(mach)
    if(tile.objects.length>1)Object.assign(p,{x:0,z:0})
    else if(lip){
      p.x=tile.stall.x
      p.z+=1.7*tile.stall.front
    }
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,start,cross,pass,restart,p,tile,world,wave,motion,move}
}

export const stops=[
  ['stallTray',54,1.365],['stallCounter',54,0],['stallPost',54,-.81],
  ['stallBrace',54,-.13,1],['stallLamp',54,1.31,.47],['stallCap',54,1,1.15],
  ['stallHem',54,1.74,1.24],['stallSilk',54,0,2.45],
]
export const fruitStops=[
  ['stallPersimmon',54,-1.23,1.41,0],['stallPear',54,0,1.51,0],['stallMelon',54,1.27,1.54,0],
]
export function scene(s,mode){
  const {place,pass,cross,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place()
  return {seconds:34,frame(i){
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,...args)=>{
        counts[k]=(counts[k]??0)+1
        hear(k,...args)
      }
      if(!cross(55,1.72)||!cross(180,0,3.83))throw Error('Blocked clearance')
    }
    for(const [first,list] of [[18,stops],[468,fruitStops]]){
      const j=i-first
      if(j>=0&&j<39*list.length){
        if(j%39===0){
          const [key,...args]=list[j/39]
          if(cross(...args)||!s.contactVoice.previous.has(s.stall[key]))throw Error('Missing '+key)
        }
        if(j%39===20)p.blocked=false
      }
    }
    if(i===363||i===630||i===720||i===810)p.y=p.air=0
    if(i===333&&(!cross(85,1.74,1.24)||o.stripped!==8))throw Error('Missing hem')
    if(i===600||i===690||i===780){
      const j=(i-600)/90
      if(!cross(55,...fruitStops[j].slice(2),2.60)||o.stripped!==[9,11,15][j])throw Error('Missing fruit '+j)
    }
    if(i===876&&(!cross(180,0)||!o.hit))throw Error('Missing bare frame')
    if(i===990){
      o=place()
      if(!cross(95,1.365)||o.stripped!==7)throw Error('Three trays')
    }
    if(i===1092){
      o=place(1,-1)
      if(!cross(180,-.81)||!o.hit)throw Error('Missing full stall')
    }
    if(i===1236||i===1326||i===1464||i===1596){
      if(i===1236||i===1596)o=place()
      pass(i===1236?1.1:i===1326?1.32:1.65,0,1.3)
      moved=1
    }
    if(i===1740||i===1890){
      place(i===1740?1:8)
      restart(110,i===1740?5:23,i===1740)
      if(running)s.pushOff(1,2)
    }
    wave.update(world,p,1/60,moved,i>=1596&&i<1740,s.onPressureBreak)
    if(i===2028){
      console.log('Market',JSON.stringify(counts))
      if(counts.stallRake!==6||counts.stallTug!==1||counts.stallBreak!==2||
        counts.stallGust!==1||counts.stallPeel!==1||counts.stall!==11||
        counts.stallBillow!==26||counts.stallClothDrop!==13||counts.stallTrayDrop!==84||
        counts.stallCapDrop!==52||counts.stallLampDrop!==52||counts.stallPostDrop!==52||
        counts.stallPersimmonDrop!==182||counts.stallPearDrop!==182||counts.stallMelonDrop!==70||
        !tile.objects.every(t=>t.hit)||s.cascades.groups.get('timber')?.next!==3)throw Error('Changed stall events')
    }
    p.running=running&&i<1986
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
