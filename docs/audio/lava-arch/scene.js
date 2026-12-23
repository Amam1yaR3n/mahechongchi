import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

// Local coordinates follow the generated arch at (0,-2), including its yaw.
export function fixture(sound,reduced=false){
  const p={x:-11,z:-170,y:0,age:5,yaw:0,v:31,game:41,air:0,peak:0,fall:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion()
  world.refresh(p,5)
  const tile=world.at(p.x,p.z),model=tile.arch,wave=world.pressure
  const c=Math.cos(model.yaw),sn=Math.sin(model.yaw)
  for(const t of world.tiles.values()){
    t.vents=[];t.objects=[];t.movers=[];t.fringe=[];t.bombs=[]
    t.arch=t.smoker=t.pumice=t.dome=null
  }
  world.giants=[]
  const {move}=createMovement(p,world,motion,sound,{smash(){}},reduced)
  function place(u=0,z=0){
    const dx=u*c+z*sn,dz=z*c-u*sn
    const parts=model.parts.map(a=>{
      const b=a.slice()
      b[1]+=dx
      b[3]+=dz
      return b
    })
    const o={...model,parts,x:model.x+dx,z:model.z+dz}
    tile.objects.push(o)
    tile.arch=o
    return o
  }
  function start(mach,u=0,z=9,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{x:model.x+c*u*model.s+sn*z,z:model.z-sn*u*model.s+c*z,
      y,yaw:-model.yaw,air:y,peak:y,fall:0,blocked:false,game,v:pace(game,5).v})
  }
  function run(kmh,u=0,y=0){
    start(kmh/MACH_KMH,u,9,y)
    return move(-sn,-c,17,kmh)
  }
  return {place,start,run,world,wave,p,motion,tile}
}

export function scene(s,mode){
  const {place,start,run,world,wave,p,motion,tile}=fixture(s)
  let arch=place(),drops=0,crowns=0,piers=0,bursts=0
  const running=mode==='run'
  function emit(kind,...args){
    if(kind==='archCrown')crowns++
    if(kind==='archPier')piers++
    if(kind==='lavaArch')bursts++
    if(kind==='rockDrop'&&args[3]==='archDrop')drops++
    s.onPressureBreak(kind,...args)
  }
  function reset(){
    tile.objects.length=0
    arch=place()
  }
  return {seconds:14.5,frame(i){
    let moved=0
    if(i===18&&run(460,-8))throw Error('Missed stop')
    if(i===39)p.blocked=false
    if(i===60&&(!run(550,0,6)||arch.parts.length!==4))throw Error('Missed crown')
    if(i===98)start(.6)
    if(i===156&&(!run(990,8)||arch.parts.length!==2))throw Error('Missed isolated pier')
    if(i===240){
      reset()
      if(!run(1000,-8)||arch.parts.length!==2)throw Error('Missed shear')
    }
    if(i===342){
      reset()
      start(3.3,7)
      moved=1
    }
    if(i===438){
      start(6.6,-8)
      moved=1
    }
    if(i===522){
      reset()
      start(6.6,3)
      moved=1
    }
    if(i===624){
      reset()
      start(110,0,0)
      wave.pushOff(world,p,p,23,1)
      if(running)s.pushOff(1,5)
    }
    if(i===732){
      tile.objects.length=0
      start(110,0,0)
      for(const u of [-12,12])for(const z of [-15,-5,5,15])place(u,z)
      wave.pushOff(world,p,p,23,1)
      if(running)s.pushOff(1,5)
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===756&&s.cascades.groups.get('lavaArch')?.next!==3)throw Error('Missing density layers')
    if(i===848){
      if(crowns!==1||piers!==1||bursts!==10||drops!==113)throw Error('Unexpected arch events '+[crowns,piers,bursts,drops])
      console.log('crown, piers, bursts, landings',crowns,piers,bursts,drops)
    }
    p.running=running&&i<820
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2?1:-1,{leftHeight:0,rightHeight:0})
  }}
}
