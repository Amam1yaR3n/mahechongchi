import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:-291,y:0,age:6,yaw:0,v:48,game:101,air:0,peak:0,fall:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion()
  world.refresh(p,6)
  const tile=world.at(p.x,p.z),model=tile.iron,wave=world.pressure
  for(const t of world.tiles.values()){
    t.columns=[];t.objects=[];t.movers=[];t.fringe=[]
    t.iron=t.bubble=t.fountain=t.crater=t.cluster=null
  }
  world.giants=[]
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  function place(dx=0,dz=0){
    const parts=model.parts.map(a=>{
      const b=a.slice()
      b[1]+=dx
      b[3]+=dz
      return b
    })
    const o={...model,parts,x:model.x+dx,z:model.z+dz}
    tile.objects.push(o)
    tile.iron=o
    return o
  }
  function start(mach,x=0,z=12,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{x:model.x+x,z:model.z+z,y,air:y,peak:y,fall:0,blocked:false,game,v:pace(game,6).v})
  }
  function run(kmh,x=0,ds=24,y=0){
    start(kmh/MACH_KMH,x,12,y)
    return move(0,-1,ds,kmh)
  }
  return {place,start,run,move,world,wave,p,motion,tile}
}

export function scene(s,mode){
  const {place,start,run,world,wave,p,motion,tile}=fixture(s)
  let o=place(),plates=0,heavy=0,settled=0,peels=0,bursts=0
  const running=mode==='run'
  function emit(kind,...args){
    if(kind==='ironScale')peels++
    if(kind==='iron')bursts++
    if(args[3]==='ironPlateDrop')plates++
    if(args[3]==='ironHeavyDrop')heavy++
    if(args[3]==='ironSettleDrop')settled++
    s.onPressureBreak(kind,...args)
  }
  function reset(){
    tile.objects.length=0
    o=place()
  }
  return {seconds:14,frame(i){
    let moved=0
    if(i===18&&run(730,-5))throw Error('Missed stop')
    if(i===42)p.blocked=false
    if(i===63&&(!run(880,-5)||o.parts.length!==4))throw Error('Missed lip')
    if(i===161){
      reset()
      if(run(1539)||o.hit||o.parts.length!==4)throw Error('Heel must stop the runner')
    }
    if(i===185)p.blocked=false
    if(i===251&&(!run(1540)||!o.hit))throw Error('Missed exposed core')
    if(i===368){
      reset()
      start(3.3,-5)
      moved=1
    }
    if(i===457){
      start(11,6)
      moved=1
    }
    if(i===565){
      reset()
      start(110,0,27)
      wave.pushOff(world,p,p,23,1)
      if(running)s.pushOff(1,6)
    }
    if(i===675){
      tile.objects.length=0
      start(11,0,6)
      // Overlap eight meteorites to exercise all three density thresholds.
      for(const x of [-18,-6,6,18])for(const z of [0,-15])place(x,z)
      moved=1
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===693&&s.cascades.groups.get('iron')?.next!==3)throw Error('Missing density layers '+bursts)
    if(i===818){
      if(peels!==3||bursts!==9||plates!==23||heavy!==30||settled!==33)throw Error('Iron contacts changed')
      console.log('peels, bursts, plates, heavy, settled',peels,bursts,plates,heavy,settled)
    }
    p.running=running&&i<796
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2?1:-1,{leftHeight:0,rightHeight:0})
  }}
}
