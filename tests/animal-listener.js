import {buildSync} from 'esbuild'
import {setup} from './audio-context.js'

const {outputFiles}=buildSync({
  stdin:{contents:"export {contacts} from './src/contacts/sounds.js'; export {animalHits} from './src/wildlife/sounds.js'",resolveDir:process.cwd()},
  bundle:true,format:'esm',write:false,loader:{'.pcm':'binary'},
})
const {contacts,animalHits}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))

export function animalListener(t,type,fixture){
  const {sound:s,plays}=setup(t,null,null,null,animalHits,contacts)
  const {hit,warning}=s.giantHits.get(type)
  const events=[],hear=s.onPressureBreak
  s.onPressureBreak=(kind,d,side,w,bank,o)=>{
    events.push({kind,d,side,w,bank,o})
    hear(kind,d,side,w,bank,o)
  }
  function flush(){for(const v of s.breakVoices)v.flush()}
  function reset(reduced=false){
    s.stopImpacts()
    events.length=plays.length=0
    const scene=fixture(s,reduced)
    const {wave,p,world}=scene
    function tick(moved=0,dt=1/60){
      s.ctx.currentTime+=dt
      wave.update(world,p,dt,moved,reduced,s.onPressureBreak)
      flush()
    }
    return {...scene,tick}
  }
  return {s,hit,warning,plays,events,flush,reset}
}
