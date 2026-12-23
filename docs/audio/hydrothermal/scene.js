import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(s,reduced=false){
  const p={x:8,y:0,z:-1030,age:5,yaw:0,v:24,game:35,air:0,peak:0,fall:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion()
  world.refresh(p,5)
  const tile=world.at(p.x,p.z),model=tile.smoker,wave=world.pressure
  for(const t of world.tiles.values()){
    t.vents=[];t.objects=[];t.movers=[];t.fringe=[];t.bombs=[]
    t.arch=t.smoker=t.pumice=t.dome=null
  }
  world.giants=[]
  const {move}=createMovement(p,world,motion,s,{smash(){}},reduced)
  function place(dx=0,dz=0){
    const pipes=model.pipes.map(q=>{
      const pieces=q.pieces.map(a=>{
        const b=a.slice()
        b[1]+=dx
        b[3]+=dz
        return b
      })
      return {...q,x:q.x+dx,z:q.z+dz,pieces}
    })
    const o={...model,pipes,x:model.x+dx,z:model.z+dz,parts:pipes.flatMap(q=>q.pieces)}
    tile.objects.push(o)
    tile.smoker=o
    return o
  }
  function start(mach,pipe=model.pipes[0],y=0,dx=0,dz=6){
    const game=gameAtMach(mach)
    Object.assign(p,{x:pipe.x+dx,z:pipe.z+dz,y,air:y,peak:y,fall:0,blocked:false,game,v:pace(game,5).v})
  }
  return {place,start,move,world,wave,p,motion,tile}
}

export function scene(s,mode){
  const {p,motion,world,wave,tile,start,move,place}=fixture(s)
  const o=place(),[main,side]=o.pipes
  const run=mode==='run'
  let vents=0,bursts=0,drops=0
  function emit(k,...args){
    if(k==='smokerLip')vents++
    if(k==='smoker')bursts++
    if(k==='smokerDrop')drops++
    s.onPressureBreak(k,...args)
  }
  function reset(){
    tile.objects.length=0
    return place()
  }
  return {seconds:13.5,frame(i){
    let moved=0
    if(i===18){
      start(210/MACH_KMH)
      if(move(0,-1,9))throw Error('Expected blocked contact')
    }
    if(i===34)p.blocked=false
    if(i===60){
      start(210/MACH_KMH,main,o.h+.41)
      wave.time=(1.465-main.phase)*main.period
      if(!move(0,-1,9)||!isFinite(s.jetVoice.last)||o.parts.length!==4)throw Error('Missed the water jet')
    }
    if(i===108){
      start(386/MACH_KMH,main,main.s*5.15)
      if(!move(0,-1,9)||o.parts.length!==3)throw Error('Missed crown')
    }
    if(i===138)start(386/MACH_KMH)
    if(i===198){
      start(710/MACH_KMH,side,0,-.45)
      if(!move(0,-1,9)||side.pieces.length||o.hit)throw Error('Missed side pipe')
    }
    if(i===288){
      start(756/MACH_KMH)
      if(!move(0,-1,9)||!o.hit)throw Error('Missed the main pipe')
    }
    if(i===366){
      reset()
      start(1.65,main,0,5)
      moved=1
    }
    if(i===462){
      start(3.3,main,0,-6)
      moved=1
    }
    if(i===546){
      reset()
      start(110,main,0,-10)
      wave.pushOff(world,p,p,23,1)
      if(run)s.pushOff(1,5)
    }
    if(i===666){
      // Eight translated sites at equal radius. All eight see the inner front.
      tile.objects.length=0
      start(110,main,0,0,0)
      for(let k=0;k<8;k++)place(13*Math.cos(k*Math.PI/4),13*Math.sin(k*Math.PI/4))
      wave.pushOff(world,p,p,23,1)
      if(run)s.pushOff(1,5)
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===686&&s.cascades.groups.get('smoker')?.next!==3)throw Error('Missing density layers')
    if(i===790){
      if(vents!==1||bursts!==10||drops!==44)throw Error('Wrong vent events '+[vents,bursts,drops])
      console.log('vents, bursts, entries',vents,bursts,drops)
    }
    p.running=run&&i<767
    s.update(p,motion,run&&i%10===0,'sea',(i/10)%2?1:-1,{leftHeight:0,rightHeight:0,wakeLevel:.37,wakeRise:.19})
  }}
}
