import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false,inland=false){
  const p={x:inland?-1059.34:-4.22,z:inland?-1168.66:-1070.28,y:0,age:3,yaw:0,v:38,game:68,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,3)
  const tile=world.at(p.x,p.z),model=tile.icicles,peak=tile.peaks.find(a=>a.icicles===model)
  const {x,y,z,s,yaw}=model,c=Math.cos(yaw),sn=Math.sin(yaw)
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.objects=[];t.vegetation=null;t.peaks=[];t.movers=[];t.fringe=[]
    t.camp=t.floe=t.icicles=null
  }
  world.giants=[]
  function place(support=false){
    const o=tile.icicles={...model,parts:model.parts.slice()}
    tile.objects=[o]
    world.peaks=tile.peaks=support?[{...peak,icicles:o}]:[]
    return o
  }
  function start(mach,u=-9,v=4,h=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,3).v,x:x+(u*c+v*sn)*s,z:z+(v*c-u*sn)*s,
      y:y+h*s,air:h*s,yaw:Math.PI/2-yaw,peak:0,fall:0,blocked:false})
  }
  function cross(kmh,u,v,du,dv,h=0){
    const length=Math.hypot(du,dv),dx=(c*du+sn*dv)/length,dz=(c*dv-sn*du)/length
    start(kmh/MACH_KMH,u,v,h)
    p.yaw=Math.atan2(dx,-dz)
    return move(dx,dz,length*s,kmh)
  }
  function restart(radius=12,mach=110){
    start(mach,2.27,-.17)
    wave.pushOff(world,p,p,radius,1)
  }
  return {world,wave,p,motion,tile,place,start,cross,restart}
}

export function scene(s,mode){
  const ice=fixture(s),snow=fixture(s,false,true),running=mode==='run',counts={}
  let o=ice.place()
  return {seconds:22,frame(i){
    const scene=i>=378&&i<666?snow:ice
    const {world,wave,p,motion,place,start,cross,restart}=scene
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(kind,d,l,w,b,source)=>{
        const key=b??kind
        counts[key]=(counts[key]??0)+1
        hear(kind,d,l,w,b,source)
      }
      if(!cross(80,-6,-1.45,12,0))throw Error('Blocked clear lane')
    }
    if(i===18&&cross(109,3.79,4,0,-5,2))throw Error('Missing short stop')
    if(i===63&&cross(109,2.27,4,0,-5))throw Error('Missing long stop')
    if(i===108&&cross(439,0,4,0,-4,5.12))throw Error('Missing ledge stop')
    if(i===42||i===87||i===132)p.blocked=false
    if(i===153||i===378){
      o=place()
      if(!cross(110,1.39,4,0,-4,1.6)||o.parts.length!==17)throw Error('Missing short tip')
    }
    if(i===219||i===444){
      if(!cross(110,2.27,4,0,-5)||o.parts.length!==16)throw Error('Missing long tip')
    }
    if(i===285||i===510){
      o=place()
      if(!cross(440,0,4,0,-4,5.12)||!o.hit)throw Error('Missing ledge')
    }
    if(i===612){
      o=place()
      if(!cross(250,-6,0,12,0,2.8)||o.parts.length!==9)throw Error('Missing transverse hits')
    }
    if(i===660&&s.cascades.groups.get('icicle')?.next!==3)throw Error('Missing consecutive breaks')
    if(i===666||i===756){
      o=place()
      start(i===666?1.1:1.65)
      moved=1
    }
    if(i===864){
      o=place(true)
      if(!cross(1200,0,-14,0,12,3)||!o.hit)throw Error('Missing support')
    }
    if(i===1002||i===1134){
      o=place()
      restart(i===1002?1.3:12)
      if(running)s.pushOff(1,3)
    }
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===1296){
      console.log('Icicles',JSON.stringify(counts))
      if(counts.icicleLongHit!==4||counts.icicleShortHit!==9||counts.iceLedgeHit!==2||
        counts.iceLedge!==2||counts.icicleSupport!==1||counts.iceLedgeFree!==5||
        counts.iceLedgeIceDrop!==4||counts.iceLedgeSnowDrop!==1)throw Error('Changed icicle events')
    }
    p.running=running&&i<1242
    s.update(p,motion,p.running&&i%10===0,scene===ice?'sea':'plain',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
