import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:29.61,z:-1151.63,y:0,age:6,yaw:0,v:17,game:32,air:0,peak:0,fall:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion()
  world.refresh(p,6)
  const tile=world.at(p.x,p.z),model=tile.bubble,wave=world.pressure
  for(const t of world.tiles.values()){
    t.columns=[];t.objects=[];t.movers=[];t.fringe=[]
    t.plate=t.iron=t.bubble=t.fountain=t.crater=t.cluster=null
  }
  world.giants=[]
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  function place(t=-.48,dx=0,dz=0){
    const phase=((t-wave.time)%model.period+model.period)%model.period
    const o={...model,phase,x:model.x+dx,z:model.z+dz}
    tile.objects.push(o)
    tile.bubble=o
    return o
  }
  function start(mach,x=0,z=12,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{x:model.x+x,z:model.z+z,y,air:y,peak:0,fall:0,blocked:false,game,v:pace(game,6).v,yaw:0})
  }
  function run(kmh,x=0,y=0){
    start(kmh/MACH_KMH,x,7,y)
    return move(0,-1,14,kmh)
  }
  return {place,start,run,world,wave,p,motion,tile}
}

export function scene(s,mode){
  const {place,start,run,world,wave,p,motion,tile}=fixture(s)
  let o,returns=0,drops=0,bursts=0
  const running=mode==='run'
  function emit(kind,...args){
    if(kind==='bubbleReturn')returns++
    if(kind==='bubbleDrop')drops++
    if(kind==='magmaBubble')bursts++
    s.onPressureBreak(kind,...args)
  }
  function reset(t){
    tile.objects.length=0
    o=place(t)
  }
  return {seconds:13,frame(i){
    let moved=0
    if(i===16){
      reset()
      if(!run(79,1.9)||!o.flex||o.hit)throw Error('Missing deflection')
    }
    if(i===74){
      reset(.55)
      if(!run(80)||o.hit||o.flex)throw Error('Empty pool')
    }
    if(i===105){
      reset(1.56)
      if(!run(80)||!o.hit)throw Error('Missing small pop')
    }
    if(i===181){
      reset()
      if(!run(80)||!o.hit)throw Error('Missing full pop')
    }
    if(i===261){
      reset(-.72)
      run(60)
    }
    if(i===270&&(!run(110)||!o.hit))throw Error('Compressed bubble survived')
    if(i===350){
      reset(1.7)
      start(1.1,-7)
      moved=1
    }
    if(i===427){
      reset()
      start(1.1,7)
      moved=1
    }
    if(i===513){
      reset()
      start(110,-4,16)
      wave.pushOff(world,p,p,23,1)
      if(running)s.pushOff(1,6)
    }
    if(i===605){
      tile.objects.length=0
      for(const x of [-6,0,6])place(-.4,x)
      start(1.1,0,10)
      moved=1
    }
    if(i===679){
      tile.objects.length=0
      for(const x of [-9,-3,3,9])for(const z of [0,-7])place(-.51,x,z)
      start(1.1,0,5)
      moved=1
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===697&&s.cascades.groups.get('magmaBubble')?.next!==3)throw Error('Missing density layers '+bursts)
    if(i===751){
      if(returns!==1||bursts!==14||drops!==17)throw Error('Unexpected bubble contacts')
      console.log('returns, pressure pops, drops',returns,bursts,drops)
    }
    p.running=running&&i<738
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
