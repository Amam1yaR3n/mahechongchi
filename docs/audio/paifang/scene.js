import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

export function fixture(sound,reduced=false){
  const p={x:0,z:0,y:0,age:2,yaw:0,v:20,game:26,air:0,fall:0,peak:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion(),wave=world.pressure
  world.refresh(p,2)
  const tile=world.at(0,0),model=tile.paifang
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  for(const t of world.tiles.values()){
    t.movers=[];t.objects=[];t.fringe=[];t.vegetation=null
    t.paifang=t.stall=t.barrel=t.waterTower=t.boiler=null
  }
  world.giants=[]
  function place(n=1,front=1){
    // Put the nearest corner of all eight outer plinths at the same
    // radius for the density test. The normal street has one gate.
    tile.objects=[]
    for(let i=0;i<n;i++){
      const o={...model,front,yaw:front===1?0:Math.PI,z:-23.5*front}
      if(n>1){
        const z=i&2?12:4
        o.x=(i%2?1:-1)*(8.24+.65+Math.sqrt(16**2-z*z))
        o.z=(i<4?1:-1)*(.73+z)
      }
      tile.objects.push(o)
    }
    return tile.paifang=tile.objects[0]
  }
  function start(mach,u,h=0,side=1){
    const game=gameAtMach(mach),o=tile.paifang
    Object.assign(p,{game,v:pace(game,2).v,air:h,peak:0,fall:0,blocked:false,
      x:o.x+u*o.front,z:o.z,y:h,yaw:o.yaw+(side<0?Math.PI:0)})
    return o.front*side
  }
  function cross(kmh,u,h=0,side=1,length=8){
    const sign=start(kmh/MACH_KMH,u,h,side)
    p.z+=4*sign
    return move(0,-sign,length,kmh)
  }
  function pass(mach,u=4,h=0){
    const sign=start(mach,u,h)
    p.z+=9*sign
  }
  function restart(mach=110,radius=4,u=0){
    start(mach,u)
    if(tile.objects.length>1)Object.assign(p,{x:0,z:0})
    wave.pushOff(world,p,p,radius,1)
  }
  return {place,cross,pass,restart,p,tile,world,wave,motion}
}

export const stops=[
  ['gateFoot',359,8.24],['gateLowPost',359,-8.24,1.6],['gateHighPost',659,3.32,2],
  ['gateLowBeam',359,5.78,3.1],['gateHighBeam',659,2,5.3],
  ['gateLowRoof',359,-5.78,4.6],['gateHighRoof',659,0,7.2],['gateTablet',134,0,5.26,-1],
]

export function scene(s,mode){
  const {place,cross,pass,restart,p,tile,world,wave,motion}=fixture(s)
  const running=mode==='run',counts={}
  let o=place()
  return {seconds:34,frame(i){
    let moved=0
    if(!i){
      const hear=s.onPressureBreak
      s.onPressureBreak=(k,...args)=>{
        counts[k]=(counts[k]??0)+1
        hear(k,...args)
      }
      for(const u of [-5.78,0,5.78])if(!cross(54,u))throw Error('Obstructed opening')
    }
    if(i>=18&&i<354&&(i-18)%42===0){
      const [key,...args]=stops[(i-18)/42]
      if(cross(...args)||!s.contactVoice.previous.has(s.gate[key]))throw Error('Missing '+key)
    }
    if(i<354&&i%42===39)p.blocked=false
    if(i===366&&(cross(135,0,5.26)||o.stripped!==1))throw Error('Missing beam')
    if([398,519,648,915].includes(i))p.y=p.air=0
    if(i===486&&(!cross(360,-8.24,1.6)||o.stripped!==3))throw Error('Missing left')
    if(i===612&&(!cross(360,5.78,4.6,-1)||o.stripped!==7))throw Error('Missing right')
    if(i===738&&(!cross(660,3.32)||!o.hit))throw Error('Bare hall')
    if(i===870){
      o=place(1,-1)
      if(!cross(660,0,7.2)||!o.hit)throw Error('Whole gate')
    }
    if(i===1014||i===1134||i===1260||i===1392||i===1524){
      if(i===1014||i===1392||i===1524)o=place()
      pass(i===1014?1.1:i===1134||i===1392?2.2:3.74,i===1392?-4:4)
      moved=1
    }
    if(i===1680||i===1854){
      place(i===1680?1:8)
      restart(110,i===1680?4:30)
      if(running)s.pushOff(1,2)
    }
    wave.update(world,p,1/60,moved,i>=1524&&i<1680,s.onPressureBreak)
    if(i===2010){
      console.log('Gate',JSON.stringify(counts),s.cascades.groups.get('timber')?.next)
      if(counts.gateUnhook!==1||counts.gatePeel!==1||counts.gateWing!==2||counts.gateGust!==2||
        counts.gateBreak!==2||counts.paifang!==11||counts.gateFootDrop!==106||counts.gatePostDrop!==106||
        counts.gateBeamDrop!==80||counts.gateTabletDrop!==56||counts.gateRoofDrop!==40||counts.gateSettleDrop!==40||
        !tile.objects.every(t=>t.hit)||s.cascades.groups.get('timber')?.next!==3)throw Error('Changed gate events')
    }
    p.running=running&&i<1986
    s.update(p,motion,p.running&&i%10===0,'city',(i/10)%2,{leftHeight:0,rightHeight:0})
  }}
}
