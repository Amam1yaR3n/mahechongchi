import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:11.67,z:-214.81,y:0,age:6,yaw:0,v:27,game:47,air:0,peak:0,fall:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion()
  world.refresh(p,6)
  const tile=world.at(p.x,p.z),model=tile.cluster,wave=world.pressure
  for(const t of world.tiles.values()){
    t.columns=[];t.objects=[];t.movers=[];t.fringe=[]
    t.plate=t.iron=t.bubble=t.fountain=t.crater=t.cluster=null
  }
  world.giants=[]
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  function place(dx=0,dz=0){
    const parts=model.parts.map(part=>{
      const a=part.slice()
      a[1]+=dx
      a[3]+=dz
      return a
    })
    const o={...model,parts,x:model.x+dx,z:model.z+dz}
    tile.objects.push(o)
    tile.cluster=o
    return o
  }
  function start(mach,x=0,z=12,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{x:model.x+x,z:model.z+z,y,air:y,peak:0,fall:0,blocked:false,game,v:pace(game,6).v,yaw:0})
  }
  const c=Math.cos(model.yaw),sn=Math.sin(model.yaw)
  function run(kmh,u=0,y=0){
    start(kmh/MACH_KMH,(u*c+9*sn)*model.s,(9*c-u*sn)*model.s,y)
    p.yaw=-model.yaw
    return move(-sn,-c,18*model.s,kmh)
  }
  return {place,start,run,world,wave,p,motion,tile}
}

export function scene(s,mode){
  const {place,start,run,world,wave,p,motion,tile}=fixture(s)
  let o=place(),clips=0,fans=0,clusters=0,tips=0,hearts=0,feet=0
  const running=mode==='run'
  function emit(kind,...args){
    if(kind==='crystalBlade')clips++
    if(kind==='crystalFan')fans++
    if(kind==='crystalCluster')clusters++
    if(kind==='crystalCrownDrop')tips++
    if(kind==='crystalHeartDrop')hearts++
    if(kind==='crystalFootDrop')feet++
    s.onPressureBreak(kind,...args)
  }
  function reset(){
    tile.objects.length=0
    o=place()
  }
  return {seconds:16,frame(i){
    let moved=0
    if(i===6&&(!run(40)||o.parts.length!==9))throw Error('Gap obstructed')
    if(i===29&&run(219,-5.5))throw Error('Missed stop')
    if(i===48)p.blocked=false
    if(i===74&&(!run(220,-5.5)||o.parts.length!==8))throw Error('Missed outer blade')
    if(i===167){
      reset()
      if(!run(440,2.28)||o.parts.length!==5)throw Error('Missed fan')
    }
    if(i===269){
      reset()
      if(!run(770,-2)||!o.hit)throw Error('Missed cluster')
    }
    if(i===377){
      reset()
      start(1.65,-6)
      moved=1
    }
    if(i===477){
      start(3.85,7)
      moved=1
    }
    if(i===578||i===688){
      reset()
      start(110,i===578?-29:-12,0)
      wave.pushOff(world,p,p,23,1)
      if(running)s.pushOff(1,6)
    }
    if(i===619&&o.parts.length!==8)throw Error('Pulse missed edge')
    if(i===727&&(!o.hit||s.cascades.groups.get('crystalBlade')?.next!==3))throw Error('Incomplete radial cascade')
    if(i===806){
      tile.objects.length=0
      start(3.85,0,5)
      for(const x of [-18,-6,6,18])for(const z of [0,-10])place(x,z)
      moved=1
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===824&&s.cascades.groups.get('crystalCluster')?.next!==3)throw Error('Missing density layers '+clusters)
    if(i===938){
      if(clips!==10||fans!==1||clusters!==9||tips!==105||hearts!==105||feet!==105)
        throw Error('Changed crystal contacts')
      console.log('blades, fans, clusters, tips, hearts, feet',clips,fans,clusters,tips,hearts,feet)
    }
    p.running=running&&i<910
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
