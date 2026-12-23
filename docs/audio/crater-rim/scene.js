import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:90,y:0,z:12,age:6,yaw:0,v:40,game:68,peak:0,fall:0,air:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,6)
  const tile=world.at(p.x,p.z),model=tile.crater
  const {x,z,s,yaw}=model,c=Math.cos(yaw),sn=Math.sin(yaw)
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.columns=[];t.objects=[];t.movers=[];t.fringe=[]
    t.plate=t.iron=t.bubble=t.fountain=t.crater=t.cluster=null
  }
  world.giants=[]
  function place(){
    tile.crater={...model,parts:model.parts.slice()}
    tile.objects=[tile.crater]
    return tile.crater
  }
  function start(mach,dx=-6,dz=16,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,6).v,x:x+dx,z:z+dz,y,air:Math.max(0,y),yaw:0,peak:0,fall:0,blocked:false})
  }
  function cross(kmh,y=0){
    start(kmh/MACH_KMH,-17*c*s,17*sn*s,y)
    p.yaw=Math.PI/2-yaw
    return move(c,-sn,16*s,kmh)
  }
  function gap(){
    start(40/MACH_KMH,16*sn*s,16*c*s)
    p.yaw=-yaw
    for(let i=0;i<128;i++)if(!move(-sn,-c,.25*s,40))return false
    return true
  }
  function restart(radius,dx=0,dz=0){
    start(110,dx,dz,world.height(x+dx,z+dz))
    wave.pushOff(world,p,p,radius,1)
  }
  return {world,wave,tile,model,p,motion,place,start,cross,gap,restart}
}

export function scene(s,mode){
  const {world,wave,p,place,start,cross,gap,restart,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place()
  function emit(kind,d,side,w,bank){
    const key=bank??kind
    counts[key]=(counts[key]??0)+1
    s.onPressureBreak(kind,d,side,w,bank)
  }
  return {seconds:14,frame(i){
    let moved=0
    if(i===9&&(!gap()||o.parts.length!==9))throw Error('Blocked notch')
    if(i===33&&cross(659))throw Error('Unexpected breach')
    if(i===51)p.blocked=false
    if(i===80&&(!cross(660)||o.parts.length!==8))throw Error('Missing breach')
    if(i===173){
      o=place()
      if(!cross(1200)||!o.hit)throw Error('Missing rupture')
    }
    if(i===288){
      o=place()
      start(3.3)
      moved=1
    }
    if(i===390){
      if(o.parts.length!==4)throw Error('Missing bank')
      start(8.8)
      moved=1
    }
    if(i===508){
      if(!o.hit)throw Error('Remaining bank intact')
      o=place()
      start(8.8,6)
      moved=1
    }
    if(i===630||i===732){
      if(i===630?!o.hit:o.parts.length!==8)throw Error('Unexpected extent')
      o=place()
      restart(23,i===630?-35:0)
      if(running)s.pushOff(1,6)
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===812){
      console.log('Crater events',JSON.stringify(counts))
      if(!o.hit||s.cascades.groups.get('rimBlock')?.next!==3||counts.rimSplit!==19||
        counts.rimBlock!==10||counts.rimShear!==1||counts.craterRim!==2||
        counts.rimBlockDrop+counts.rimWallDrop!==38)throw Error('Changed release or landing')
    }
    p.running=running&&i<802
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
