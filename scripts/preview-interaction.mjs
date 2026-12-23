// Render one authored encounter with the shipped Sound constructor, PCM and mixer.
// Usage from project root: node scripts/preview-interaction.mjs docs/audio/lava-bomb [run]
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { resolve } from 'node:path'
const [folder, mode='solo']=process.argv.slice(2)
if(!folder || !['solo','run'].includes(mode))throw Error('Expected a scene directory and solo or run')
const require=createRequire(import.meta.url)
const {chromium}=require(require.resolve('playwright',{paths:[process.cwd(),
  resolve(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')]}))
const game=readFileSync('src/game.js','utf8')
const imports=game.split('\n').filter(line=>/^import .*?(?:\.pcm|\/sounds\.js)'$/.test(line))
const constructor=game.match(/sound = (new Sound\(citySteps,[\s\S]*?\}\))\n/)[1]
const contents=imports.join('\n')+'\n'+
  "import { Sound } from './effects.js'\nimport { random } from './rules.js'\n"+
  "import { scene } from "+JSON.stringify(resolve(folder,'scene.js'))+"\n"+ 
  'window.render = async mode=>{const sound='+constructor+';\n'+
  String.raw`
  const {seconds,frame}=scene(sound, mode)
  const ctx=new OfflineAudioContext(2,Math.round(48000*seconds),48000)
  window.AudioContext=function(){return ctx}
  Math.random=random(579,31)
  sound.init()
  const slots=Array.from({length:Math.floor(60*(seconds-.1))},(_,i)=>ctx.suspend(i/60))
  const rendering=ctx.startRendering()
  for(let i=0;i<slots.length;i++){
    await slots[i]
    frame(i)
    await ctx.resume()
  }
  const result=await rendering, raw=new Float32Array(2*result.length)
  for(let ch=0;ch<2;ch++){
    const x=result.getChannelData(ch)
    for(let n=0;n<x.length;n++)raw[n*2+ch]=x[n]
  }
  const bytes=new Uint8Array(raw.buffer)
  let str=''
  for(let i=0;i<bytes.length;i+=16384)str+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(str)
}`
const {outputFiles}=await build({stdin:{contents,resolveDir:resolve('src')},bundle:true,format:'iife',loader:{'.pcm':'binary'},write:false})
const scratch=mkdtempSync(resolve(tmpdir(),'interaction-'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
try{
  const page=await browser.newPage()
  page.on('console',msg=>console.log(msg.text()))
  await page.addScriptTag({content:outputFiles[0].text})
  const bytes=await page.evaluate(m=>window.render(m),mode)
  const source=resolve(scratch,'game.f32')
  writeFileSync(source,Buffer.from(bytes,'base64'))
  mkdirSync(resolve(folder,'preview'),{recursive:true})
  const dest=resolve(folder,'preview',mode+'.wav')
  const args=['-f','f32le','-ar','48000','-ac','2','-i',source,'-af']
  const filter='loudnorm=I=-25:LRA=14:TP=-1.5:print_format=json'
  function report(a){
    const r=spawnSync('ffmpeg',['-nostats','-y',...a],{encoding:'utf8'})
    if (r.status)throw Error(r.stderr)
    return r.stderr
  }
  const stats=s=>JSON.parse(s.match(/\{[^{}]*"input_i"[^{}]+\}/)[0])
  const m=stats(report([...args,filter,'-f','null','-']))
  const norm=filter+':measured_I='+m.input_i+':measured_TP='+m.input_tp+':measured_LRA='+m.input_lra+
    ':measured_thresh='+m.input_thresh+':offset=0:linear=true'
  console.log('Game mix',m.input_i,'LUFS',m.input_tp,'dBTP')
  let trim=0
  for(let i=0;i<3;i++){
    const out=stats(report([...args,norm+',volume='+trim+'dB','-ar','48000','-c:a','pcm_s24le',dest]))
    if(out.normalization_type!=='linear')throw Error('Loudness target needs more headroom')
    const meter=report(['-i',dest,'-af','ebur128=peak=true','-f','null','-']).split('Summary:').at(-1)
    const integrated=Number(meter.match(/I:\s*([-.0-9]+)/)[1])
    const peak=Number(meter.match(/Peak:\s*([-.0-9]+)/)[1])
    if(peak>-1)throw Error('Insufficient peak headroom')
    console.log(dest,integrated,'LUFS',peak,'dBTP')
    if(Math.abs(integrated+25)<=.11)break
    if(i===2)throw Error('Unable to match audition levels')
    trim+=-25-integrated
  }
}finally{
  await browser.close()
  rmSync(scratch,{recursive:true,force:true})
}
