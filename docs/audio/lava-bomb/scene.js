import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {pace} from '../../../src/rules.js'

// One isolated, landed spindle from the first volcanic field.
// Re-arm its pose between examples. The final dense pass is a deliberate stress test.
export function fixture(sound) {
  const p={x:0,y:0,z:-96,age:5,v:32,game:50,air:0,fall:0,peak:0,shake:0,yaw:0,running:true}
  const motion=new Motion(),world=new World(new Scene())
  world.refresh(p,5)
  const tile=world.at(0,-96),wave=world.pressure
  const bomb=tile.bombs[0]
  wave.update(world,p,.01,1,false)
  wave.update(world,p,bomb.duration,0,false)
  const {x,z}=bomb
  for(const a of world.tiles.values()){
    a.vents=[];a.objects=[];a.movers=[];a.bombs=[];a.fringe=[]
    a.arch=a.smoker=a.pumice=null
  }
  world.giants=[]
  const {move}=createMovement(p,world,motion,sound,{smash(){}},false)
  function place(game,side=0,front=4){
    Object.assign(p,{game,v:pace(game,5).v,x:x-side,y:0,z:z+front,air:0,blocked:false})
    tile.bombs=[{...bomb,hit:false}]
    return tile.bombs[0]
  }
  return {world,p,wave,motion,move,place,tile,bomb}
}

export function scene(sound,mode){
  const {p,wave,world,place,move,motion,tile,bomb}=fixture(sound)
  const run=mode==='run'
  let hits=0,landings=0
  function callback(kind,...args){
    if(kind==='lavaBomb')hits++
    if(kind.endsWith('Drop'))landings++
    sound.onPressureBreak(kind,...args)
  }
  return {seconds:7,frame(i){
    let moved=0
    if(i===0)place(34)
    if(i===18){
      if(move(0,-1,5))throw Error('missed block')
    }
    if(i===42)p.blocked=false
    if(i===60){
      const target=place(79)
      if(!move(0,-1,5)||!target.hit)throw Error('missed hit')
    }
    if(i===144){
      place(152,-6,6)
      moved=1
    }
    if(i===228){
      place(364,8,6)
      wave.pushOff(world,p,p,24,1)
      if(run)sound.pushOff(1,5)
    }
    if(i===312){
      place(210,0,8)
      tile.bombs=Array.from({length:8},(_,n)=>({...bomb,x:bomb.x+3*n-10.5,z:bomb.z-n,hit:false}))
      moved=1
    }
    wave.update(world,p,1/60,moved,false,callback)
    if(i===328&&(hits!==10||sound.cascades.groups.get('lavaBomb')?.next!==3))throw Error('wake/cascade count '+hits)
    if(i===400)console.log('wave events',hits,'shell drops',landings)
    p.running=run&&i<370
    sound.update(p,motion,run&&i%10===0,'plain',(i/10)%2?1:-1,{leftHeight:0,rightHeight:0})
  }}
}
