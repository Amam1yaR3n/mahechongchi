import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {canter} from '../../../src/courser.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:0,y:0,age:2,yaw:0,v:20,game:26,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,2)
  const tile=world.at(0,0),model=tile.horse
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
  }
  world.giants=[]
  function place(n=1,travel=3.23){
    tile.movers=[]
    for(let i=0;i<n;i++){
      const o={...model,offset:travel-wave.time*model.speed}
      if(n>1)o.tile={...tile,x:(i%4-1.5)*6,z:-7*Math.floor(i/4)}
      canter(o,wave.time)
      tile.movers.push(o)
    }
    return tile.movers[0]
  }
  function start(mach,x=3,z=8,y=0){
    const game=gameAtMach(mach),o=tile.movers[0]
    Object.assign(p,{game,v:pace(game,2).v,x:o.x+x,z:o.z+z,y,air:y,yaw:0,peak:0,fall:0,blocked:false})
  }
  function cross(kmh,z=0,y=0){
    start(kmh/MACH_KMH,-4,z,y)
    p.yaw=Math.PI/2
    return move(1,0,7,kmh)
  }
  function restart(mach=110,x=5,radius=11){
    start(mach,x,0)
    wave.pushOff(world,p,p,radius,1)
  }
  return {world,wave,p,tile,motion,place,start,cross,restart}
}

export const stops=[
  ['horseTail',-1.84,0],['horse',-1.21,0],['horseLeg',1,0],['horseHoof',1.55,0],
  ['horseSaddle',-.52,0],['horseStirrup',0,0],['horseMuzzle',1.87,0],['horseBridle',1.32,1.89],
]

export function scene(s,mode){
  const {world,wave,p,place,start,cross,restart,motion}=fixture(s)
  const counts={},running=mode==='run'
  let o=place()
  return {seconds:25,frame(i){
    world.moveTraffic(p,wave.time)
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(kind,...rest)=>{
        counts[kind]=(counts[kind]??0)+1
        hear(kind,...rest)
      }
      if(!cross(420,-.9,2.23)||o.hit)throw Error('Rump clearance')
    }
    const j=i-18
    if(j>=0&&j<672){
      if(j%84===0){
        const [key,z,y]=stops[j/84]
        o=place(1,[4.72,5.465,4.273,3.23,5.018,3.528,4.571,5.763][j/84])
        if(cross(419,z,y)||!s.contactVoice.previous.has(s.contacts.get(key)))throw Error('Missing '+key)
      }
      if(j%84===30)p.blocked=false
    }
    if(i===690||i===798){
      o=place(1,i===690?3.23:3.75)
      if(!cross(420,i===690?-.52:0)||!o.flight)throw Error('Missing leap')
    }
    let moved=0
    if(i===906||i===996||i===1098||i===1111||i===1338){
      if(i!==1111)o=place(i===1338?8:1)
      else if(!o.alert)throw Error('Missing warning')
      if(i===1338)start(10,9,9)
      else start(i===906||i===1098?1.1:1.54,i===996?-3:3)
      moved=1
    }
    if(i===1220){
      o=place()
      restart()
      if(running)s.pushOff(1,2)
    }
    wave.update(world,p,1/60,moved,i>=996&&i<1098,s.onPressureBreak)
    if(i===1470){
      console.log('Courser',JSON.stringify(counts))
      if(counts.horseHit!==2||counts.horse!==11||counts.horseAlert!==2||
        counts.horseLand+counts.horseDiagonal!==13||s.cascades.groups.get('horse')?.next!==3||
        s.cascades.groups.get('horseLand')?.next!==3)throw Error('Changed horse events')
    }
    p.running=running&&i<1452
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
