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
  const tile=world.at(0,0),model=tile.barrel
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  const nearby=[]
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.barrel=t.waterTower=t.boiler=null
    if(t!==tile&&Math.max(Math.abs(t.i),Math.abs(t.j))<=1)nearby.push(t)
  }
  world.giants=[]
  function place(n=1,front=model.front){
    // For the restart stress case use eight mover slots on one street.
    // Each barrel keeps the same pavement height and factory wall.
    tile.objects=[]
    for(const t of nearby)t.barrel=null
    for(let i=0;i<n;i++){
      const o={...model,front,yaw:front===1?0:Math.PI,z:-12.37*front}
      o.x+=1.85*(i-(n-1)/2)
      if(i)nearby[i-1].barrel=o
      else tile.barrel=o
      tile.objects.push(o)
    }
    return tile.barrel
  }
  function start(mach,h=0){
    const game=gameAtMach(mach),o=tile.barrel
    Object.assign(p,{game,v:pace(game,1).v,air:h,peak:0,fall:0,blocked:false,
      x:o.x,z:o.z+3*o.front,y:h,yaw:o.yaw})
  }
  function cross(kmh,offset=0,h=0,side=false){
    start(kmh/MACH_KMH,h)
    const o=tile.barrel
    if(side){
      p.x=o.x-3
      p.z=o.z
      p.yaw=Math.PI/2
      return move(1,0,3.62,kmh)
    }
    p.x+=offset
    return move(0,-o.front,3.62,kmh)
  }
  function pass(mach,h=0){
    start(mach,h)
    p.yaw=Math.PI/2
    p.z=0
  }
  function restart(mach=110,radius=3,offset=0){
    start(mach)
    if(tile.objects.length>1)Object.assign(p,{x:model.x,z:0})
    else Object.assign(p,{x:tile.barrel.x+offset,z:tile.barrel.z})
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,start,cross,pass,restart,p,tile,world,wave,motion,move}
}

export function scene(s,mode){
  const {place,pass,cross,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place()
  return {seconds:24.5,frame(i){
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,...args)=>{
        counts[k]=(counts[k]??0)+1
        hear(k,...args)
      }
      if(!cross(55,.87,1.522))throw Error('Should miss the bevel')
    }
    if(i===18||i===60){
      const key=i===18?'barrelBand':'barrelLip'
      if(cross(69,0,i===18?0:1.522)||!s.contactVoice.previous.has(s.barrel[key]))throw Error('Missing '+key)
    }
    if(i===102||i===561||i===1143){
      o=place()
      if(cross(70,.14)||!o.tumble)throw Error('Missing tip')
    }
    if(i===243||i===288){
      if(!o.resting||cross(164,0,0,i===288))throw Error('Missing resting contact')
    }
    if(i===330||i===447||i===580){
      if(i===447)o=place()
      if(!cross(165)||!o.hit)throw Error('Missing split')
    }
    if(i===693||i===749||i===873||i===993){
      if(i!==749)o=place()
      pass(i===693||i===993?1.1:1.32)
      moved=1
    }
    if(i===1203||i===1326){
      if(i===1326)place(8)
      restart(110,i===1326?32:.265,i===1326?0:-.91)
      if(running)s.pushOff(1,1)
    }
    wave.update(world,p,1/60,moved,i>=993&&i<1143,s.onPressureBreak)
    if(i===1455){
      console.log('Barrel',JSON.stringify(counts))
      if(counts.barrelGust!==2||counts.barrel!==11||counts.barrelHeadDrop!==56||
        counts.barrelStaveDrop!==392||counts.barrelHoopDrop!==112||
        !tile.objects.every(t=>t.hit)||s.cascades.groups.get('timber')?.next!==3)throw Error('Changed barrel events')
    }
    p.running=running&&i<1410
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
