import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

// Use the real radial plates of the ash-field dome at (0,-3).
export function fixture(sound,reduced=false){
  const p={x:0,z:-296,y:0,age:5,yaw:0,v:31,game:41,air:0,peak:0,fall:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion()
  world.refresh(p,5)
  const tile=world.at(p.x,p.z),model=tile.dome,wave=world.pressure
  for(const t of world.tiles.values()){
    t.vents=[];t.objects=[];t.movers=[];t.fringe=[];t.bombs=[]
    t.arch=t.smoker=t.pumice=t.dome=null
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
    tile.dome=o
    return o
  }
  function start(mach,x=0,z=13,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{x:model.x+x,z:model.z+z,y,air:y,peak:y,fall:0,blocked:false,game,v:pace(game,5).v})
  }
  function run(kmh,x=0,ds=26,y=0){
    start(kmh/MACH_KMH,x,13,y)
    return move(0,-1,ds,kmh)
  }
  return {place,start,run,move,world,wave,p,motion,tile}
}

export function scene(s,mode){
  const {place,start,run,world,wave,p,motion,tile}=fixture(s)
  let o=place(),drops=0,lids=0,peels=0,bursts=0
  const running=mode==='run'
  function emit(kind,...args){
    if(kind==='domeShell')peels++
    if(kind==='lavaDome')bursts++
    if(kind==='rockDrop'&&args[3]==='domeDrop')drops++
    if(kind==='rockDrop'&&args[3]==='domeLidDrop')lids++
    s.onPressureBreak(kind,...args)
  }
  function reset(){
    tile.objects.length=0
    o=place()
  }
  return {seconds:14,frame(i){
    let moved=0
    if(i===18&&run(390,11))throw Error('Missed stop')
    if(i===42)p.blocked=false
    if(i===60&&(!run(550,11)||o.parts.length!==11))throw Error('Missed the cool toe')
    if(i===120&&(!run(550,-9,13)||o.parts.length!==10))throw Error('Missed a hot plate')
    if(i===186){
      reset()
      if(run(1099)||o.hit||o.parts.length!==10)throw Error('Core should stop the runner')
    }
    if(i===210)p.blocked=false
    if(i===258&&(!run(1100)||!o.hit))throw Error('Missed exposed core')
    if(i===366){
      reset()
      start(2.2,-9,7)
      moved=1
    }
    if(i===444){
      start(7.7,10,7)
      moved=1
    }
    if(i===546){
      reset()
      start(110,0,13)
      wave.pushOff(world,p,p,23,1)
      if(running)s.pushOff(1,5)
    }
    if(i===666){
      tile.objects.length=0
      start(7.7,0,1)
      // Deliberately pack eight sites within one pressure front.
      for(const x of [-18,-6,6,18])for(const z of [0,-16])place(x,z)
      moved=1
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===684&&s.cascades.groups.get('lavaDome')?.next!==3)throw Error('Missing density layers')
    if(i===813){
      if(peels!==1||bursts!==10||drops!==123||lids!==11)throw Error('Dome events '+[peels,bursts,drops,lids])
      console.log('peels, bursts, plates, lids',peels,bursts,drops,lids)
    }
    p.running=running&&i<787
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2?1:-1,{leftHeight:0,rightHeight:0})
  }}
}
