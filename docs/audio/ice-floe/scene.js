import {Scene} from 'three'
import {World,generate} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement,soundFooting} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={age:3,x:4.66,z:-860.45,y:0,air:0,fall:0,peak:0,shake:0,v:14,game:16,yaw:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,3)
  const tile=world.at(p.x,p.z),{x,z,s,yaw}=tile.floe,c=Math.cos(yaw),sn=Math.sin(yaw)
  for(const t of world.tiles.values()){
    t.objects=[];t.vegetation=null;t.peaks=[];t.movers=[];t.fringe=[]
    t.camp=t.floe=t.icicles=null
  }
  world.peaks=[];world.giants=[]
  const {move,settle}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  function place(){
    const o=tile.floe=generate(tile.i,tile.j,3).floe
    o.tile=tile
    tile.objects=[o]
    return o
  }
  function start(mach,u=-10,v=7,h=0){
    const game=gameAtMach(mach)
    Object.assign(p,{x:x+(c*u+sn*v)*s,z:z+(c*v-sn*u)*s,air:h,peak:h,fall:0,
      game,v:pace(game,3).v,yaw:Math.PI/2-yaw,blocked:false})
    p.y=world.height(p.x,p.z)+h
  }
  function step(du,dv,kmh){
    const ds=Math.hypot(du,dv),dx=(c*du+sn*dv)/ds,dz=(c*dv-sn*du)/ds
    p.yaw=Math.atan2(dx,-dz)
    return move(dx,dz,ds*s,kmh)
  }
  function cross(kmh,u=-3,h=0){
    start(kmh/MACH_KMH,u,-8,h)
    return step(0,16,kmh)
  }
  function restart(radius=14,mach=110){
    start(mach,-3.45,-.08)
    wave.pushOff(world,p,p,radius,1)
  }
  const foot=()=>soundFooting(tile,p,'sea')
  return {world,wave,p,tile,motion,place,start,step,cross,restart,foot,settle}
}

export function scene(s,mode){
  const {world,wave,p,motion,place,start,cross,restart,foot,step}=fixture(s)
  const running=mode==='run',counts={}
  let o=place(),side=0
  const count=k=>counts[k]=(counts[k]??0)+1
  return {seconds:23,frame(i){
    let moved=0,beat=false
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,d,l,w,b,...rest)=>{
        count(b??k)
        hear(k,d,l,w,b,...rest)
      }
      if(!running)s.wind.disconnect()
    }
    // Matched tempo on the dry shelf and across the shallow melt pond.
    if(i===0||i===112)start(28/MACH_KMH,i===0?2.7:-3.45,i===0?-3.4:-1.45)
    if(i<82||i>=112&&i<194){
      const j=i%112
      if(!step(0,.033,28))throw Error('Blocked stride')
      beat=j%12===6
      if(beat)count(foot())
    }
    if(i===85||i===197)start(28/MACH_KMH,-9,0)
    if(i===240||i===384||i===528){
      o=place()
      if(!cross(i===528?440:165,i===384?3:-3)||o.parts.length!==(i===240?2:i===384?1:0))
        throw Error('Unexpected direct hit')
    }
    if(i===678||i===798){
      if(i===678)o=place()
      start(i===678?1.1:1.98)
      moved=1
    }
    if(i===924||i===1062){
      o=place()
      restart(i===924?1.3:14)
      if(running)s.pushOff(1,3)
    }
    if(i===1206){
      o=place()
      start(165/MACH_KMH,-3,-8)
      step(0,16,165)
      start(1.98)
      moved=1
    }
    wave.update(world,p,1/60,moved,false,s.onPressureBreak)
    if(i===1360){
      console.log('Floe',JSON.stringify(counts))
      if(counts.floeFlex!==2||counts.floeUnload!==2||counts.floeDeck!==7||counts.floePond!==7||
         counts.floePieceHit!==4||counts.floeHit!==1||counts.floePiece!==4||counts.floe!==3||
         counts.floeRebound!==7||counts.floeFinish!==16||counts.floeDrop!==16)throw Error('Changed floe events')
    }
    p.running=i<213?beat||running:running&&i<1320
    if(i>=213&&p.running)beat=i%10===0
    s.update(p,motion,beat,foot(),side,{leftHeight:0,rightHeight:0})
    if(beat)side^=1
  }}
}
