import {Scene} from 'three'
import {World} from '../../../src/world.js'
import {Motion} from '../../../src/motion.js'
import {createMovement} from '../../../src/movement.js'
import {MACH_KMH,pace} from '../../../src/rules.js'
import {gameAtMach} from '../../../tests/game-at-mach.js'

// Isolate the original ocean cluster, preserving its scale, direction, bob
// and individual collision hulls. Each fresh approach starts at the same site.
export function fixture(sound,reduced=false){
  const p={x:-13,z:-950,y:0,age:5,yaw:0,v:18,game:30,air:0,peak:0,fall:0,shake:0,running:true}
  const world=new World(new Scene()),motion=new Motion()
  world.refresh(p,5)
  const tile=world.at(p.x,p.z),model=tile.pumice,wave=world.pressure
  const c=Math.cos(model.yaw),sn=Math.sin(model.yaw)
  for(const t of world.tiles.values()){
    t.vents=[];t.objects=[];t.movers=[];t.fringe=[];t.bombs=[]
    t.arch=t.smoker=t.pumice=t.dome=null
  }
  world.giants=[]
  const {move}=createMovement(p,world,motion,sound,{smash(){},land(){}},reduced)
  function place(){
    const o={...model,rocks:model.rocks.map(a=>({...a}))}
    tile.objects=[o]
    tile.pumice=o
    return o
  }
  function start(mach,x=0,z=10,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{x:model.x+x,z:model.z+z,y,air:y,peak:y,fall:0,blocked:false,game,v:pace(game,5).v,yaw:0})
  }
  function cross(u,kmh,y=0){
    start(kmh/MACH_KMH,(u*c+10*sn)*model.s,(10*c-u*sn)*model.s,y)
    p.yaw=-model.yaw
    return move(-sn,-c,20*model.s,kmh)
  }
  return {place,cross,start,world,wave,p,motion,tile}
}

export function scene(s,mode){
  const {place,cross,start,world,wave,p,motion}=fixture(s)
  let o=place(),skips=0,entries=0,drifts=0,fans=0
  const running=mode==='run'
  function emit(kind,...args){
    if(kind==='pumiceSmall')drifts++
    if(kind==='pumice')fans++
    if(kind==='pumiceSkipDrop')skips++
    if(kind==='pumiceSinkDrop')entries++
    s.onPressureBreak(kind,...args)
  }
  return {seconds:13,frame(i){
    let moved=0
    if(i===18){
      cross(-7.44,75)
      if(!o.rocks[1].push)throw Error('Missed push')
    }
    if(i===66){
      o=place()
      cross(-7.44,110)
      if(o.rocks.length!==7)throw Error('Missed small rock')
    }
    if(i===153){
      o=place()
      cross(-1.8,220)
      if(!o.hit)throw Error('Missed slab')
    }
    if(i===243){
      o=place()
      cross(-2.5,220)
      if(!o.hit||s.cascades.groups.get('pumiceSmall')?.start!==s.cascades.groups.get('pumice')?.start)
        throw Error('Missed consecutive hits')
    }
    if(i===339){
      o=place()
      start(1.1,-9,8)
      moved=1
    }
    if(i===423){
      start(1.32,9,8)
      moved=1
    }
    if(i===519){
      o=place()
      start(110,0,12)
      wave.pushOff(world,p,p,23,1)
      if(running)s.pushOff(1,5)
    }
    // Three deliberately close approaches to the loose right ribbon.
    if(i===627||i===630||i===633){
      o=place()
      cross(i===633?4:5.4,110)
    }
    wave.update(world,p,1/60,moved,false,emit)
    if(i===645){
      const g=s.cascades.groups.get('pumiceSmall')
      if(g?.count!==8||g.next!==3)throw Error('Small hits '+g?.count+' layers '+g?.next)
    }
    if(i===760){
      if(drifts!==1||fans!==2||skips!==57||entries!==57)throw Error('Pumice events '+[drifts,fans,skips,entries])
      console.log('drifts, fans, skips, entries',drifts,fans,skips,entries)
    }
    p.running=running&&i<730
    s.update(p,motion,running&&i%10===0,'sea',(i/10)%2?1:-1,{leftHeight:0,rightHeight:0,wakeLevel:.37,wakeRise:.19})
  }}
}
