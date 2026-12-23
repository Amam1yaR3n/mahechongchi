import { hull, joint, link } from './shape.js'
const hide=0x97523b, tan=0xe0a668, dark=0x533638, tooth=0xffedc3
export const skull=hull([[-5.7,1.04,.76,-.69],[-4.99,1.53,1.14,-.92],[-3.28,1.49,1.09,-.87],
  [-1.68,2.09,2.07,-1.11],[.32,1.99,1.66,-1.21],[1.01,1.38,1.06,-1.12]],8)
export const rex={
  type:'rex',radius:16,center:6.32,mass:1.41,lift:1.18,
  pose(o,t,a) {
    return {travel:2.7*Math.sin(.62*t),heave:.21*Math.cos(t*4.68),
      pitch:.13+.043*Math.sin(t*4.68)+a.turn,roll:.063*Math.cos(2.34*t)+.38*a.swing}
  },
  draw(b,o,t,a) {
    b.put('haunch',0,0,0,6.05,5.95,10.49,hide)
    b.put('haunch',0,-1.42,-1.09,4.62,3.8,7.69,tan)
    for(let j=-2;j<=2;j++) b.put('stone',0,2.33-.21*j*j,j*1.58,4.32,1.34,1.16,dark,0,.05)
    joint(b,0,.06,3.08,.27*Math.sin(t*2.34),-.08,0,()=>{
      link(b,[0,0,0],[0,0,5.49],4.13,hide)
      joint(b,0,0,5.25,.41*Math.sin(t*2.34-.92)-a.swing,.27+.69*a.lift,0,()=>{
        link(b,[0,0,0],[0,0,6.23],2.94,hide,'taper')
      })
    })
    for(const s of [-1,1]) {
      const k=2.34*t+(s>0?Math.PI:0), stride=Math.cos(k), step=Math.max(0,Math.sin(k))
      const knee=[s*2.48,-2.27+.72*step+1.01*a.lift,-1.17+stride]
      const ankle=[s*2.16,-4.52+.94*step+1.28*a.lift,1.82+1.4*stride]
      const toe=[s*2.15,-5.98+.83*step+2.06*a.lift+.19*stride,.79+1.71*stride]
      link(b,[s*1.87,.63,1.38],knee,3.38,hide)
      b.put('haunch',s*2.04,-.22,1.08,3.32,4.41,4.26,hide,0,.39)
      link(b,knee,ankle,1.73,hide)
      link(b,ankle,toe,1.09,dark)
      for(let j=-1;j<=1;j++)
        link(b,toe,[toe[0]+.92*j,toe[1]-.17,toe[2]-2.49+.39*Math.abs(j)],.79,dark,'taper')
      const elbow=[s*2.27,-1.61,-3.69]
      link(b,[s*1.88,-.26,-3.36],elbow,.71,hide)
      link(b,elbow,[s*1.94,-1.35+a.lift,-5.14],.53,tan)
    }
    joint(b,0,.91,-3.53,.15*Math.cos(t),.06*Math.sin(t*2.34)+.26*a.lift+.21*a.brace,0,()=>{
      link(b,[0,0,1],[0,2.06,-3],4.22,hide)
      joint(b,0,2.24,-3.44,0,-.12+.16*Math.sin(t*1.44),0,()=>{
        b.put('skull',0,0,0,1,1,1,hide)
        for(const s of [-1,1]) {
          b.put('stone',s*1.96,.67,-1.69,.56,.91,1.07,dark)
          b.put('stone',s*2.16,.69,-1.76,.29,.47,.52,0xffc03b)
          b.put('stone',s*1.88,1.24,-1.78,.96,.61,1.97,hide,s*.15,.27)
          b.put('stone',s*1.38,.35,-5.01,.38,.32,.52,dark)
          for(let j=0;j<7;j++) {
            const z=-2.16-.53*j,x=s*(1.36-.064*j)
            link(b,[x,-.65,z],[x,-1.4+.16*(j%2),z],.37,tooth,'taper')
          }
        }
        const roar=Math.max(0,Math.cos(t*1.56))**6
        joint(b,0,-.86,-.53,0,-.09-.42*roar-.73*a.lift,0,()=>{
          b.put('haunch',0,-.54,-2.11,2.98,1.21,5.37,tan)
          b.put('haunch',0,.06,-2.28,2.59,.44,4.85,0xb33036)
          for(const s of [-1,1]) for(let j=0;j<5;j++)
            b.put('taper',s*1.06,.1,-1.69-j*.61,.29,.59,.29,tooth)
        })
      })
    })
  },
}
