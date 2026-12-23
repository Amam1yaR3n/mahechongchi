// Equal-area census for docs/各时代物体分布.md. Each region contains
// nine whole tiles. Count a kind once no matter how many pieces it has.
import { generate } from '../src/world.js'
import { destructionKind } from '../src/destruction.js'
import { INTRO_RADIUS } from '../src/rules.js'

const radius=96,width=2*radius+1
const fields=['objects','growth','movers','swimmers','giants','peaks','turbines','vents','bombs','columns','flock']
const roadside={1:['waterTower','boiler','barrel','coalPile'],2:['stall','paifang','stoneLantern']}
const rows=[]
for(let age=0;age<7;age++){
  const grid=[],kinds=new Set(),coverage={},streets={},outer={}
  let cities=0,cityKinds=0
  for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++){
    const tile=generate(i,j,age),present=new Set()
    for(const field of fields)for(const o of tile[field]??[])present.add(destructionKind(o))
    grid.push(present)
    // The starting rings deliberately showcase landmarks. Measure ordinary
    // terrain separately, including blocks with no roadside fixtures.
    if(Math.hypot(i,j)>=INTRO_RADIUS){
      const region=outer[tile.kind]??={tiles:0,occupied:{}}
      region.tiles++
      for(const key of present)region.occupied[key]=(region.occupied[key]??0)+1
      if(tile.kind==='city' && roadside[age]){
        const n=roadside[age].filter(key=>present.has(key)).length
        const histogram=region.roadside??={}
        histogram[n]=(histogram[n]??0)+1
      }
      if(tile.kind==='plain' && age>=5){
        const repetitive=present.size===1 && present.has('lavaRock') ||
          age===6 && present.size===2 && present.has('lavaRock') && present.has('basalt')
        if(repetitive)region.rockOnly=(region.rockOnly??0)+1
      }
    }
    for(const key of present){
      kinds.add(key)
      coverage[key]=(coverage[key]??0)+1
    }
    if(tile.kind==='city'){
      cities++
      cityKinds+=present.size
      const key=[...present].sort().join('+')
      streets[key]=(streets[key]??0)+1
    }
  }
  let total=0
  for(let i=1;i<width-1;i++)for(let j=1;j<width-1;j++){
    const region=new Set()
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
      for(const key of grid[a*width+b])region.add(key)
    }
    total+=region.size
  }
  rows.push({age,tiles:grid.length,types:kinds.size,regionalMean:total/(width-2)**2,
    cities,cityMean:cities?cityKinds/cities:null,coverage,streets,outer})
}
for(const row of rows){
  row.exclusive=Object.keys(row.coverage).filter(k=>rows.every(other=>other===row||!other.coverage[k]))
  console.log(JSON.stringify(row))
}
