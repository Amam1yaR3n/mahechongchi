import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {campDistance} from '../../../src/ice-camp.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:-5.86,z:-293.79,y:0,age:3,yaw:0,v:38,game:68,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,3)
  const tile=world.at(p.x,p.z),model=tile.camp
  const {x,y,z,s,yaw}=model,c=Math.cos(yaw),sn=Math.sin(yaw)
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.objects=[];t.vegetation=null;t.peaks=[];t.movers=[];t.fringe=[]
    t.camp=t.floe=t.icicles=null
  }
  world.giants=[]
  function place(n=1){
    tile.objects=[]
    for(let i=0;i<n;i++){
      const u=n>1?(i%4-1.5)*10:0,v=-12*Math.floor(i/4)
      const parts=model.parts.map(a=>{
        const b=a.slice()
        b[1]+=u
        b[3]+=v
        return b
      })
      const fire={...model.fire,x:model.fire.x+u,z:model.fire.z+v}
      tile.objects.push({...model,x:x+u,z:z+v,parts,fire})
    }
    return tile.camp=tile.objects[0]
  }
  function start(mach,dx=-4,dz=17,height=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,3).v,x:x+dx,z:z+dz,y:y+height,air:height,yaw:0,peak:0,fall:0,blocked:false})
  }
  function cross(kmh,u,v,du,dv,height=0){
    const length=Math.hypot(du,dv),dx=(c*du+sn*dv)/length,dz=(c*dv-sn*du)/length
    start(kmh/MACH_KMH,(u*c+v*sn)*s,(v*c-u*sn)*s,height*s)
    p.yaw=Math.atan2(dx,-dz)
    return move(dx,dz,length*s,kmh)
  }
  function restart(edge=false){
    start(110,0,0)
    wave.pushOff(world,p,p,edge?campDistance(tile.camp,p)/.95:23,1)
  }
  return {world,wave,p,motion,tile,place,start,cross,restart}
}

export function scene(s,mode){
  const {world,wave,p,place,start,cross,restart,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place()
  return {seconds:23,frame(i){
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(kind,...args)=>{
        counts[kind]=(counts[kind]??0)+1
        hear(kind,...args)
      }
      if(!cross(275,0,7,0,-14)||o.hit)throw Error('Blocked entrance')
    }
    let moved=0
    if(i===18&&cross(84,6,0,-6,0))throw Error('Missing hide')
    if(i===63&&cross(274,3.5,7,0,-7))throw Error('Missing pole')
    if(i===108&&cross(274,2.4,7,0,-7))throw Error('Missing rib')
    if(i===42||i===87||i===132)p.blocked=false
    if(i===153)cross(60,5.22,5,0,-5)
    if(i===213&&(!cross(85,6,0,-6,0)||o.parts.length!==12))throw Error('Missing tear')
    if(i===315&&(!cross(200,-7,-2,14,0)||o.parts.length!==10))throw Error('Two tears expected')
    if(i===426&&(!cross(275,2.4,7,0,-7)||!o.hit))throw Error('Missing broken arch')
    if(i===546){
      o=place()
      if(!cross(275,6,0,-6,0)||!o.hit)throw Error('Missing collapse')
    }
    if(i===666||i===762||i===873){
      if(i===666)o=place()
      start(i===666?1.1:i===762?1.32:1.98,i===666?-4:5)
      moved=1
    }
    if(i===984||i===1098){
      o=place()
      restart(i===984)
      if(running)s.pushOff(1,3)
    }
    if(i===1224){
      o=place(8)
      start(10,0,11)
      moved=1
    }
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===1360){
      console.log('Camp',JSON.stringify(counts))
      if(counts.campBrush!==1||counts.campGust!==3||counts.campTear!==3||counts.campPeel!==2||
         counts.campHit!==2||counts.iceCamp!==10||counts.campOut!==12||
         s.cascades.groups.get('iceCamp')?.next!==3)throw Error('Changed camp events')
    }
    p.running=running&&i<1320
    s.update(p,motion,running&&i%10===0,'plain',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
