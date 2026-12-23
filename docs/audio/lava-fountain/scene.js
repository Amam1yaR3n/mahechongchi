import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:15.53,z:-1070,y:0,age:6,yaw:0,v:31,game:47,air:0,peak:0,fall:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion()
  world.refresh(p,6)
  const tile=world.at(p.x,p.z),model=tile.fountain,wave=world.pressure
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
    tile.fountain=o
    return o
  }
  function start(mach,x=0,z=12,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{x:model.x+x,z:model.z+z,y,air:y,peak:y,fall:0,blocked:false,game,v:pace(game,6).v,yaw:0})
  }
  const c=Math.cos(model.yaw),sn=Math.sin(model.yaw)
  function run(kmh,u=0,y=0){
    start(kmh/MACH_KMH,(u*c+10*sn)*model.s,(10*c-u*sn)*model.s,y)
    p.yaw=-model.yaw
    return move(-sn,-c,20*model.s,kmh)
  }
  return {place,start,run,world,wave,p,motion,tile}
}

export function scene(s,mode){
  const {place,start,run,world,wave,p,motion,tile}=fixture(s)
  let o=place(),banks=0,beads=0,deflections=0,peels=0,bursts=0
  const running=mode==='run'
  function emit(kind,...args){
    if(kind==='fountainFlow')deflections++
    if(kind==='fountainRim')peels++
    if(kind==='fountain')bursts++
    if(kind==='fountainBeadDrop')beads++
    if(args[3]==='fountainBankDrop')banks++
    s.onPressureBreak(kind,...args)
  }
  function reset(){
    tile.objects.length=0
    o=place()
  }
  return {seconds:15,frame(i){
    let moved=0
    if(i===18&&run(400,4.65))throw Error('Missed stop')
    if(i===43)p.blocked=false
    if(i===62&&(!run(110)||!o.wind))throw Error('Missed pool')
    if(i===134&&(!run(440,4.65)||o.parts.length!==5))throw Error('Missed rim')
    if(i===211){
      reset()
      if(!run(990,-2.35)||!o.hit)throw Error('Missed vent')
    }
    if(i===305){
      reset()
      start(1.1,-6)
      moved=1
    }
    if(i===388){
      start(2.2,-6)
      moved=1
    }
    if(i===464){
      start(5.5,7)
      moved=1
    }
    if(i===556){
      reset()
      start(110,0,25)
      wave.pushOff(world,p,p,23,1)
      if(running)s.pushOff(1,6)
    }
    if(i===646){
      reset()
      if(!run(989.99,-2.35)||o.parts.length!==3)throw Error('Missed bank')
    }
    if(i===707&&(!run(989.99,2.35)||!o.hit))throw Error('Last lip must shut off the vent')
    if(i===795){
      tile.objects.length=0
      start(5.5,0,4)
      for(const x of [-15,-5,5,15])for(const z of [0,-10])place(x,z)
      moved=1
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===813&&s.cascades.groups.get('fountain')?.next!==3)throw Error('Missing density layers '+bursts)
    if(i===887){
      if(deflections!==1||peels!==2||bursts!==9||banks!==70||beads!==17)throw Error('Fountain events changed')
      console.log('deflections, peels, bursts, banks, beads',deflections,peels,bursts,banks,beads)
    }
    p.running=running&&i<862
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2?1:-1,{leftHeight:0,rightHeight:0})
  }}
}
