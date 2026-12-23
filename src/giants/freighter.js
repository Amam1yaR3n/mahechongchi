import { Vector3 } from 'three'
import { random } from '../rules.js'
import { hull } from './shape.js'
export const cargoShape={keel:hull([[-26,.22,4,1],[-21,5.28,4,-2],[-16,6.8,4,-4],
  [16,6.8,4,-4],[22,5.94,4,-2.5],[23,5.61,4,-2]],8)}
const white=0xffefd9, navy=0x233853, paint=[0xd04a31,0x337392,0xe19e38,0x23827c,0x904244]
function load(each) {
  for(let j=0;j<5;j++) for(let i=-1;i<=1;i++) {
    const layers=2+(i===0 || (j+i)%3===0)
    for(let k=0;k<layers;k++) each(i*3.39,5.1+k*2.84,-14.6+j*6.3,paint[(i+5+2*j+3*k)%5],k===layers-1)
  }
}
export const freighter={
  type:'freighter',radius:26,center:.74,water:true,lift:.85,mass:1.72,
  pose(o,t,a) {
    return {heave:.25*Math.sin(t),roll:.04*Math.sin(.89*t)+a.turn+1.06*a.swing,pitch:.33*a.lift}
  },
  gust(wave,o,f,m) { this.launch(wave,o,f,m) },
  launch(wave,o,f,m) {
    const topOnly=!o.flight, limited=topOnly || f.reduced
    if(o.unloaded==='all' || (limited && o.unloaded)) return
    const rng=random(o.x,o.z)
    load((x,y,z,c,top)=>{
      if(top ? o.unloaded : limited) return
      const v=new Vector3(x,y,z).applyMatrix4(m)
      const power=f.reduced?.31:topOnly?.57:1
      // During a glancing pass clear the nearest rail before gravity
      // brings a container back down to deck height.
      const side=Math.sign(x) || (z>0?1:-1)
      const slide=side*(12+rng()*5)*(f.reduced?.74:1)
      const vx=topOnly ? Math.cos(o.yaw)*slide+f.dx*.2 : (x*4+f.dx*.73)*power
      const vz=topOnly ? -Math.sin(o.yaw)*slide+f.dz*.2 : (f.dz*.87+z*.61)*power
      const box=wave.chip(v.x,v.y,v.z,vx,(15+rng()*17)*power,vz,3.23,2.69,6,c,rng,0,'box',true)
      box.yaw=o.yaw
      box.life=2.6
      box.turn*=power
    })
    o.unloaded=limited?'top':'all'
  },
  draw(b,o) {
    b.put('keel',0,0,0,1.07,1,1,navy)
    b.put('box',0,3.26,.6,10.1,.85,37,0xb53825)
    b.put('box',0,7.4,16.4,8.43,9.1,5.99,white)
    b.put('box',0,11.76,16.1,11.46,1.83,6.71,navy)
    b.put('box',0,13,16,12,.7,7,white)
    b.put('box',0,14.45,18,3.6,3.6,2.96,0xdc5634)
    b.put('box',0,16.4,18,3.7,.73,3,navy)
    for(const s of [-1,1]) b.put('box',s*4.89,13.96,16,.25,4.13,.27,white)
    if(o.unloaded!=='all') load((x,y,z,c,top)=>{
      if(!top || !o.unloaded) b.put('box',x,y,z,3.23,2.69,6,c)
    })
  },
}
