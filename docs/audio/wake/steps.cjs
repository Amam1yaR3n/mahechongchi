// Run from the project root. Only the audition is written, never game assets.
const fs = require('node:fs')
const {buildSync} = require(process.cwd() + '/node_modules/esbuild')
const {chromium} = require(process.env.HOME + '/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
const code = `
import { Sound } from './effects.js'
import { Scene } from 'three'
import { Motion } from './motion.js'
import { makeRunner } from './runner.js'
import city from './city-steps.pcm'
import grass from './grass-steps.pcm'
import ridge from './ridge-steps.pcm'
import beach from './beach-steps.pcm'
import sea from './sea-steps.pcm'
import desert from './desert-steps.pcm'
window.capture=async()=>{
 const ctx=new OfflineAudioContext(1,9*48000,48000)
 let t=0,seed=315
 const runner=makeRunner(new Scene()), motion=new Motion()
 Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 window.AudioContext=function(){return new Proxy(ctx,{get(c,k){
  if(k==='currentTime')return t
  if(k==='createBufferSource')return ()=>{
    const src=c.createBufferSource(),start=src.start.bind(src)
    src.start=(at=t,...args)=>start(at,...args)
    return src
  }
  const x=c[k]
  return typeof x==='function'?x.bind(c):x
 }})}
 const sound=new Sound(city,grass,ridge,beach,sea,desert)
 sound.init()
 const p={running:false,blocked:false,age:0,air:0,v:0}
 const contacts=[]
 for(let i=0;i<540;i++){
  t=i/60
  p.running=t>=2.25&&t<8.25
  const u=Math.max(0,Math.min(1,(t-3)/4.7))
  p.v=34+118*u*u*(3-2*u)
  const step=runner.animate(1/60,p.running,p.v,0,0,t,motion)
  if(step)contacts.push(i)
  sound.update(p,motion,step,'sea',runner.stepSide)
 }
 const b=await ctx.startRendering(),buf=new Uint8Array(b.getChannelData(0).buffer)
 let data=''
 for(let i=0;i<buf.length;i+=12288)data+=btoa(String.fromCharCode(...buf.subarray(i,i+12288)))
 return {contacts,data}
}
`
const js=buildSync({stdin:{contents:code,resolveDir:process.cwd()+'/src'},bundle:true,loader:{'.pcm':'binary'},write:false}).outputFiles[0].text
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  const page=await browser.newPage()
  await page.addScriptTag({content:js})
  const {data,contacts}=await page.evaluate(()=>capture())
  fs.writeFileSync(__dirname+'/steps.f32',Buffer.from(data,'base64'))
  console.log(contacts.length,contacts)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
