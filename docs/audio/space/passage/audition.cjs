// Run from the game root with Playwright on NODE_PATH. Seed only the private copy.
const {chromium}=require('playwright')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')
const root=process.cwd()
const dir=path.resolve(process.argv[2])
const frames=path.join(dir,'frames')
const base=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'mach-take-'))
fs.mkdirSync(frames,{recursive:true})
fs.cpSync('src',base+'/src',{recursive:true})
fs.copyFileSync('build.mjs',base+'/build.mjs')
fs.symlinkSync(root+'/node_modules',base+'/node_modules','dir')
function insert(file,from,to) {
  const name=base+'/src/'+file
  const code=fs.readFileSync(name,'utf8')
  if (!code.includes(from)) throw Error(from)
  fs.writeFileSync(name,code.replace(from,to))
}
insert('observatory.js','reset(seed = Math.floor(Math.random()*0x100000000))','reset(seed = 19)')
insert('passage/sound.js','this.voices.add(source)','this.voices.add(source); window.events.push({key, time:this.ctx.currentTime+delay,level,loop,pan})')
execFileSync(process.execPath,['build.mjs','--debug=1,7,0'],{cwd:base})
;(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']})
  try {
    const page=await browser.newPage({viewport:{width:1024,height:576}})
    const errors=[]
    page.on('pageerror',e=>{errors.push(e);console.error(e)})
    await page.addInitScript(()=>{
      const native=requestAnimationFrame
      let next,time=0
      window.events=[]
      window.requestAnimationFrame=fn=>{
        if (!next || fn.name===next.name) {next=fn;return 1}
        return native(fn)
      }
      window.step=()=>new Promise(done=>native(()=>{next(time+=1000/30);done()}))
      window.AudioContext=class extends OfflineAudioContext {
        constructor(){super(2,33*48000,48000); window.mix=this}
      }
    })
    await page.goto('file://'+base+'/dist-debug/index.html')
    await page.addStyleTag({content:'#debugInfo{display:none}'})
    await page.evaluate(()=>{const q=document.querySelector('#quality');q.value='high';q.dispatchEvent(new Event('change'))})
    for(let i=0;i<35;i++)await page.evaluate(()=>step())
    await page.mouse.move(600,420)
    await page.mouse.down()
    for(let i=0;i<990;i++){
      await page.evaluate(async i=>{
        await step()
        if(i<989) {
          const done=mix.suspend((i+1)/30)
          if(!i)window.rendered=mix.startRendering()
          else await mix.resume()
          await done
        }
      },i)
      if(errors.length) throw errors[0]
      if(process.env.VIDEO)await page.screenshot({path:frames+'/'+i+'.jpg',type:'jpeg',quality:96})
      if(i%60===0)console.log(i,await page.evaluate(()=>events.map(e=>e.key).slice(-4)))
    }
    const take=await page.evaluate(async()=>{
      await mix.resume()
      const pcm=await rendered, data=new Float32Array(pcm.length*2)
      for(let i=0;i<2;i++)pcm.getChannelData(i).forEach((value,j)=>data[2*j+i]=value)
      const bytes=new Uint8Array(data.buffer), blocks=[]
      for(let i=0;i<bytes.length;i+=32768)blocks.push(String.fromCharCode(...bytes.subarray(i,i+32768)))
      return {events,audio:btoa(blocks.join(''))}
    })
    fs.writeFileSync(dir+'/game.f32',Buffer.from(take.audio,'base64'))
    fs.writeFileSync(dir+'/events.json',JSON.stringify(take.events,null,2)+'\n')
    console.table(take.events)
  }finally{
    await browser.close()
    fs.rmSync(base,{recursive:true,force:true})
  }
})()
