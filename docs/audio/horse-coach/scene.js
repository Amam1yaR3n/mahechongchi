import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {driveCoach} from '../../../src/horse-coach.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:0,y:0,age:1,yaw:0,v:20,game:26,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,1)
  const tile=world.at(0,0),model=tile.movers.find(o=>o.type==='coach')
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.barrel=null
  }
  world.giants=[]
  function place(n=1,dist=24){
    tile.movers=[]
    for(let i=0;i<n;i++){
      const o={...model,offset:dist+i*7.5}
      driveCoach(o,0)
      tile.movers.push(o)
    }
    return tile.movers[0]
  }
  function start(mach,u=-1.28,h=0,side=1){
    const game=gameAtMach(mach),{pivot}=tile.movers[0]
    Object.assign(p,{game,v:pace(game,1).v,air:h,peak:0,fall:0,blocked:false,
      x:pivot.x+u,z:pivot.z+4*side,y:h,yaw:side===1?0:Math.PI})
  }
  function cross(kmh,u=-1.28,h=0,side=1){
    start(kmh/MACH_KMH,u,h,side)
    return move(0,-side,7,kmh)
  }
  function restart(mach=110,radius=7){
    start(mach)
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,start,cross,restart,p,tile,world,wave,motion,move}
}

export const stops=[
  ['coachRear',-1.92,0],['coachFront',0,0],['coachCab',-1.34,1.55],['coachSeat',.2,1.18],
  ['coachDriver',.2,1.6],['coachShaft',1.1,0],['coachHorse',2.54,1.2],['coachHead',4.15,0],
]

export function scene(s,mode){
  const {place,start,cross,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place(),since=0
  return {seconds:21.5,frame(i){
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,d,l,w,b,...rest)=>{
        const key=k==='carDrop'?b:k
        counts[key]=(counts[key]??0)+1
        hear(k,d,l,w,b,...rest)
      }
      if(!cross(275,1.1,1.2)||o.hit)throw Error('Shaft clearance')
    }
    const j=i-18
    if(j>=0&&j<336){
      if(j%42===0){
        const [key,u,h]=stops[j/42]
        if(cross(274,u,h)||!s.contactVoice.previous.has(s.coach[key]))throw Error('Missing '+key)
      }
      if(j%42===20)p.blocked=false
    }
    if(i===366||i===546){
      o=place()
      if(!cross(275,i===366?-1.92:1.1,0,i===366?1:-1)||!o.hit)throw Error('Coach did not detach')
    }
    if(i===726){
      o=place()
      start(1.32)
      moved=1
    }
    if(i===906||i===1092){
      o=i===906?place():place(8,10)
      since=i
      if(i===906)restart()
      else{
        start(110)
        p.x=0
        wave.pushOff(world,p,p,36,1)
      }
      if(running)s.pushOff(1,1)
    }
    if(i>=906)world.moveTraffic(p,(i-since)/60)
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===1270){
      console.log('Coach',JSON.stringify(counts))
      if(counts.coachHit!==2||counts.coach!==10||counts.coachCall!==12||
        counts.coachWheelDrop!==24||counts.coachRimDrop!==24||counts.coachAxle!==24||
        !tile.movers.every(a=>a.hit)||s.cascades.groups.get('coach')?.next!==3)throw Error('Changed coach events')
    }
    p.running=running&&i<1248
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
