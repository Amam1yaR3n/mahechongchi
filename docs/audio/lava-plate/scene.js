import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {plateFooting} from '../../../src/lava-plate.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:24.37,z:-971.96,y:0,age:6,yaw:0,v:31,game:47,air:0,peak:0,fall:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion()
  world.refresh(p,6)
  const tile=world.at(p.x,p.z),model=tile.plate,wave=world.pressure
  for(const t of world.tiles.values()){
    t.columns=[];t.objects=[];t.movers=[];t.fringe=[]
    t.plate=t.iron=t.bubble=t.fountain=t.crater=t.cluster=null
  }
  world.giants=[]
  const {move,settle}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  function place(dx=0,dz=0){
    const parts=model.parts.map(a=>{
      const b=a.slice()
      b[1]+=dx
      b[3]+=dz
      return b
    })
    const o={...model,parts,x:model.x+dx,z:model.z+dz}
    tile.objects.push(o)
    tile.plate=o
    return o
  }
  function start(mach,x=0,z=12,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{x:model.x+x,z:model.z+z,y,air:y,peak:y,fall:0,blocked:false,game,v:pace(game,6).v,yaw:0})
  }
  const c=Math.cos(model.yaw),sn=Math.sin(model.yaw)
  function approach(kmh,u=0,v=8,y=0){
    start(kmh/MACH_KMH,(u*c+v*sn)*model.s,(v*c-u*sn)*model.s,y)
    p.yaw=-model.yaw
  }
  const step=(ds,kmh)=>move(-sn,-c,ds,kmh)
  function run(kmh,u=0,y=0){
    approach(kmh,u,8,y)
    return step(16*model.s,kmh)
  }
  return {place,start,approach,step,run,settle,world,wave,p,motion,tile}
}

export function scene(s,mode){
  const {place,start,approach,step,run,world,wave,p,motion,tile}=fixture(s)
  let o=place(),corners=0,centres=0,peels=0,bursts=0,feet=0
  const running=mode==='run'
  function emit(kind,...args){
    if(kind==='platePiece')peels++
    if(kind==='lavaPlate')bursts++
    if(args[3]==='plateCornerDrop')corners++
    if(args[3]==='plateCentreDrop')centres++
    s.onPressureBreak(kind,...args)
  }
  function reset(){
    tile.objects.length=0
    o=place()
  }
  return {seconds:14,frame(i){
    let moved=0
    if(!i){
      approach(45)
      if(!running)s.wind.disconnect()
    }
    if(i<110)step(p.v/60,45)
    if(i===136&&(!run(275,4.75)||o.parts.length!==5))throw Error('Missed edge')
    if(i===213){
      reset()
      if(!run(660)||!o.hit)throw Error('Missed full plate')
    }
    if(i===313){
      reset()
      start(1.65,-6)
      moved=1
    }
    if(i===398){
      start(3.3,7)
      moved=1
    }
    if(i===498){
      reset()
      start(110,0,26)
      wave.pushOff(world,p,p,23,1)
      if(running)s.pushOff(1,6)
    }
    if(i===594){
      reset()
      if(!run(659.99)||o.hit)throw Error('Missed centre strip')
    }
    if(i===696){
      tile.objects.length=0
      start(3.3,0,4)
      for(const x of [-15,-5,5,15])for(const z of [0,-11])place(x,z)
      moved=1
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===714&&s.cascades.groups.get('lavaPlate')?.next!==3)throw Error('Missing density layers '+bursts)
    const surface=plateFooting(world.at(p.x,p.z),p,'plain')
    const contact=i%10===0
    if(contact&&surface==='lavaPlate')feet++
    motion.updateFlight(p,1/60,false)
    p.running=i<793&&(running||surface==='lavaPlate')
    s.update(p,motion,contact,surface,(i/10)%2,{leftHeight:0,rightHeight:0})
    if(i===821){
      if(feet!==5||peels!==2||bursts!==9||corners!==67||centres!==11)throw Error('Changed plate events')
      console.log('footfalls, peels, bursts, corners, centres',feet,peels,bursts,corners,centres)
    }
  }}
}
