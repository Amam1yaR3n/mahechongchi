import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

// Keep the real five-prism geometry and its contact planes. Isolate the
// deposit from unrelated damage and translate copies only for the stress pass.
export function fixture(sound){
  const p={x:0,y:0,z:0,age:5,yaw:0,v:26,game:36,air:0,peak:0,fall:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion()
  world.refresh(p,5)
  const tile=world.at(0,0),wave=world.pressure
  const model=tile.objects.find(o=>o.type==='sulfur'&&o.x>0)
  for(const t of world.tiles.values()){
    t.vents=[];t.objects=[];t.movers=[];t.fringe=[];t.bombs=[]
    t.arch=t.smoker=t.pumice=null
  }
  world.giants=[]
  const {move}=createMovement(p,world,motion,sound,{smash(){}},false)
  function place(dx=0,dz=0){
    const parts=model.parts.map(part=>{
      const a=part.slice()
      a[1]+=dx
      a[3]+=dz
      return a
    })
    const o={...model,parts,x:model.x+dx,z:model.z+dz}
    tile.objects.push(o)
    return o
  }
  function start(game,x=0,z=5){
    Object.assign(p,{x:model.x+x,z:model.z+z,y:0,game,v:pace(game,5).v,air:0,blocked:false})
  }
  return {p,wave,world,tile,place,start,move,motion}
}

export function scene(s,mode){
  const {p,world,tile,wave,motion,place,start,move}=fixture(s)
  let o=place(),peels=0,bursts=0,falls=0
  const run=mode==='run'
  function emit(k,...args){
    if(k==='sulfurSide')peels++
    if(k==='sulfur')bursts++
    if(k==='sulfurDrop')falls++
    s.onPressureBreak(k,...args)
  }
  function reset(){
    tile.objects.length=0
    o=place()
  }
  return {seconds:8.5,frame(i){
    let moved=0
    if(i===18){
      start(30,-1.75)
      if(move(0,-1,8))throw Error('Missing crystal stop')
    }
    if(i===36)p.blocked=false
    if(i===60){
      start(40,-1.75)
      if(!move(0,-1,8)||o.hit||o.parts.length!==4)throw Error('Missed side')
    }
    if(i===126){
      start(60)
      if(!move(0,-1,8)||!o.hit)throw Error('Missed spine')
    }
    if(i===204){
      reset()
      start(gameAtMach(1.1),5)
      moved=1
    }
    if(i===270){
      start(gameAtMach(1.65),-6)
      moved=1
    }
    if(i===342){
      reset()
      start(gameAtMach(110),-8)
      wave.pushOff(world,p,p,18,1)
      if(run)s.pushOff(1,5)
    }
    if(i===420){
      tile.objects.length=0
      start(gameAtMach(4),0,7)
      for(let n=0;n<8;n++)place((n%4-1.5)*6,n<4?0:-8)
      moved=1
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===438){
      if(peels!==1||bursts!==10||s.cascades.groups.get('sulfur')?.next!==3)
        throw Error('Unexpected stage count '+[peels,bursts])
      console.log('wake',peels,bursts,'landings so far',falls)
    }
    p.running=run&&i<468
    s.update(p,motion,run&&i%10===0,'plain',(i/10)%2?1:-1,{leftHeight:0,rightHeight:0})
  }}
}
