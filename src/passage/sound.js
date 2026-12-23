import { ECLIPSE, BINARY, COMET, MAGMA, AURORA, PULSAR, BLACK_HOLE, unit } from '../observatory.js'
import { smooth } from '../motion.js'
import { cloudVolume } from '../cumulus.js'

// Level and lead time for a close pass. Far-away objects remain silent.
const flybys = {
  [ECLIPSE]: ['eclipse', .76, .77],
  [BINARY]: ['binary', .78, .69],
  [COMET]: ['comet', .92, .53],
  [MAGMA]: ['magma', .64, .78],
  [AURORA]: ['aurora', .77, 1.04],
  [PULSAR]: ['pulsar', .75, .44],
  [BLACK_HOLE]: ['horizon', .64, .91],
}

// Sample the same spherical volume used by cloudUV. Two taps along the
// camera's right axis follow the banks being pushed apart by the head.
function density(rock, side) {
  const {data,width,height,depth}=cloudVolume().image
  const c=rock.bodies[0], m=rock.meteor, right=rock.frame.elements
  const x=(m.x-c.x)/c.w+side*right[0]
  const y=(m.y-c.y)/c.w+side*right[1]
  const z=(m.z-c.z)/c.w+side*right[2]
  const r=Math.hypot(x,y,z)
  const layer=Math.floor(depth*(r-1.028)/.26)
  if (layer<0 || layer>=depth) return 0
  const u=Math.floor(width*(.5+(x+.21*(z-r))/(r*.61))) & (width-1)
  const v=Math.floor(height*(.5+(y-.34*(z-r))/(r*.61))) & (height-1)
  return data[4*((layer*height+v)*width+u)]/255
}

// Preserve the spatial image of authored stereo cues.
const stereoSamples=new Set(['burst','capture','spiral','pinch','recoil','escape','plasma'])
export class PassageSound {
  constructor(ctx, out, samples, decode) {
    this.ctx = ctx
    this.out = out
    this.bank = {}
    for (const [key, bytes] of Object.entries(samples)) {
      const channels = stereoSamples.has(key) ? 2 : 1
      const clips = decode(ctx, bytes, 1, channels)
      Object.defineProperty(this.bank, key, { enumerable: true, get: () => clips[0] })
    }
    this.muted = false
    this.voices = new Set()
    this.loops = new Map()
    this.passes = new Map()
    this.inSun=false
  }
  play(key, level, loop=false, pan=0, delay=0, offset=0) {
    if (this.muted) return
    const source = this.ctx.createBufferSource()
    const gain = this.ctx.createGain()
    source.buffer = this.bank[key]
    source.loop = loop
    gain.gain.value = level
    const stereo=(loop || pan || key==='spiral') && this.ctx.createStereoPanner?.()
    source.connect(gain)
    if (stereo) {
      stereo.pan.value=pan
      gain.connect(stereo).connect(this.out)
    } else gain.connect(this.out)
    this.voices.add(source)
    source.onended = () => {
      this.voices.delete(source)
      if (source===this.plasma?.source) this.plasma=null
      source.disconnect()
      gain.disconnect()
      if (stereo) stereo.disconnect()
    }
    source.start(this.ctx.currentTime+delay,offset)
    return { source, gain:gain.gain, stereo }
  }
  sweep(key, level, pan, delay, seconds) {
    const voice=this.play(key,level,false,pan,delay)
    if (!voice?.stereo) return
    const start=this.ctx.currentTime+delay
    voice.stereo.pan.setValueAtTime(pan,start)
    voice.stereo.pan.linearRampToValueAtTime(-pan,start+seconds)
  }
  bed(key, level, lag, pan=0, rate=1) {
    if (this.muted) return
    let voice = this.loops.get(key)
    if (!voice) {
      if (level<=0) return
      voice = this.play(key,0,true)
      this.loops.set(key,voice)
    }
    if (level>0) {
      if (voice.stereo) voice.stereo.pan.setTargetAtTime(pan,this.ctx.currentTime,.085)
      voice.source.playbackRate.setTargetAtTime(rate,this.ctx.currentTime,.11)
    }
    if (level===voice.level) return
    voice.level=level
    voice.gain.setTargetAtTime(level,this.ctx.currentTime,lag)
  }
  stop(reset = true) {
    for (const source of this.voices) source.stop()
    this.voices.clear()
    this.loops.clear()
    this.tension=null
    this.spiral=null
    this.plasma=null
    // Advance the event thresholds while muted. Only a new run resets them.
    if (!reset) return
    this.passes.clear()
    this.inSun=false
    this.fused = false
    this.inRing = false
    this.low = false
    this.hit = null
  }
  strike(hit) {
    if (hit.graze) {
      this.hit=null
      this.play('graze',.69+.61*hit.incidence)
      return
    }
    this.side=this.transfer=0
    this.hit=hit
    this.previous=-1
    if (hit.singularity) {
      this.spiral=null
      if (hit.active) this.play('capture',.88)
      return
    }
    this.penetration=0
    this.play('impact',(.69+.22*hit.incidence)*(hit.delay ? 1 : .77))
    if (hit.delay) this.play('wave',.85,false,0,.075)
  }
  burst(hit) {
    if (hit.singularity) {
      this.spiral=null
      this.play('recoil',hit.active ? .9 : .62)
      return
    }
    if(hit.pulsar) {
      // The core is centred. Detune the two cap discharges slightly and
      // let each travel from its source to its own side of the stereo field.
      this.play('burst',.88)
      for(const pole of [-1,1]){
        const delay=.066+.012*pole
        const jet=this.play('shock',.38,false,.11*pole,delay)
        if(!jet) continue
        jet.source.playbackRate.value=.94+.11*pole
        const start=this.ctx.currentTime+delay
        jet.stereo?.pan.setValueAtTime(.11*pole,start)
        jet.stereo?.pan.linearRampToValueAtTime(.89*pole,start+.46)
      }
      this.play('fallout',.73,false,0,.19)
      return
    }
    if(hit.binary) {
      this.play('burst',.76,false,-.32*this.transfer)
      this.sweep('shock',.67,-.74*this.transfer,.045,hit.pair.arrival)
      return
    }
    this.play('burst',.81+.14*hit.incidence)
    this.play('shock',.53,false,0,.082)
    this.sweep('fallout',.91,-.69*this.side,.16,1.45)
  }
  follow(rig) {
    const capture=rig.pass.horizon
    if (capture && capture===this.hit) {
      const t=capture.time
      // The first .8 s belongs to the capture. Use elapsed flight time
      // to resume the long spiral at the right lap after an unmute.
      const elapsed=t-.8
      if (elapsed>=0 && elapsed<this.bank.spiral?.duration && !this.muted) {
        const pan=.51*Math.tanh(3.6*capture.head.x)
        if (!this.spiral) {
          this.spiral=this.play('spiral',elapsed>.12 ? 0 : .92,false,pan,0,elapsed)
          if (elapsed>.12) this.spiral.gain.setTargetAtTime(.92,this.ctx.currentTime,.018)
        }
        this.spiral.stereo?.pan.setTargetAtTime(pan,this.ctx.currentTime,.027)
      }
      const pinch=capture.spiral-.8
      if (this.previous<pinch && t>=pinch) this.play('pinch',.91,false,0,0,t-pinch)
      const exit=capture.burst+.4
      if (this.previous<exit && t>=exit) this.play('escape',1)
      this.previous=t
      return
    }
    const hit=rig.shot
    if (!hit || hit!==this.hit) return
    if (hit.delay && this.previous<.65 && hit.time>=.65) this.play('lift',.86)
    // Reduced motion has no hold and no limit on interior flight speed.
    // Keep the two crack transients, without a grind outlasting the exit.
    if (!rig.reduced && this.previous<hit.hold && hit.time>=hit.hold) this.play('bore',.92)
    const right=rig.frame.elements, axis=hit.axis
    const side=this.side=right[0]*axis.x+right[1]*axis.y+right[2]*axis.z
    const scale=rig.reduced ? .6 : 1
    if (this.penetration<.29 && hit.progress>=.29) {
      this.play('fault',.91*scale,false,-.46*side)
      if (!rig.reduced && !hit.exited) {
        this.tension=this.play('tension',0)
        if (this.tension) this.tension.source.playbackRate.value=.57
      }
    }
    // Raise the resonance of the shell with the advancing fracture front.
    // Clear the centre for the smaller, directional exit blast.
    if (this.tension) {
      const load=smooth(.29,.97,hit.progress)
      const now=this.ctx.currentTime
      this.tension.source.playbackRate.setTargetAtTime(.57+.98*load,now,.042)
      this.tension.gain.setTargetAtTime(hit.exited ? 0 : .24+.73*load,now,hit.exited ? .012 : .04)
      if (hit.exited) this.tension=null
    }
    if(hit.pulsar && !rig.reduced && this.penetration<.41 && hit.progress>=.41){
      const beats=this.play('pulsar',.54)
      if(beats) beats.source.playbackRate.value=1.39
    }
    if (this.penetration<.6 && hit.progress>=.6) this.play('branches',.86*scale,false,.34*side)
    if (hit.exited && this.previous<hit.exitTime) {
      this.play('breakout',1.08,false,.52*side)
      this.play('strain',.94)
    }
    if(hit.binary) {
      const {offset,arrival,reply,cold}=hit.pair
      this.transfer=(right[0]*offset.x+right[1]*offset.y+right[2]*offset.z)/offset.length()
      const pan=.53*this.transfer
      const at=hit.burst+arrival
      if(this.previous<at && hit.time>=at) {
        this.play('impact',.49,false,pan)
        this.play('strain',.63,false,pan,.21)
      }
      const echo=hit.burst+reply
      if(this.previous<echo && hit.time>=echo) {
        const voice=this.play('burst',.72,false,pan*.68)
        if(voice) voice.source.playbackRate.value=cold ? .86 : 1.17
        this.sweep('fallout',.75,pan,.08,1.45)
      }
    }
    const rejoin=hit.end-1.12
    if (!rig.reduced && this.previous<rejoin && hit.time>=rejoin) this.play('rejoin',.88)
    this.penetration=hit.progress
    this.previous=hit.time
  }
  flyby(rig) {
    const right=rig.frame.elements
    for (const body of rig.systems) {
      if (!body.live || !body.mesh.visible || this.passes.get(body)===body.start) continue
      const cue=flybys[body.index]
      if (!cue) continue
      const [key,level,lead]=cue
      const x=body.attractor.x-rig.position.x
      const y=body.attractor.y-rig.position.y
      const z=body.attractor.z-rig.position.z
      const along=x*rig.velocity.x+y*rig.velocity.y+z*rig.velocity.z
      if (along<-.22 || along>Math.min(3.6,lead*rig.pass.speed/unit)) continue
      const miss=Math.sqrt(Math.max(0,x*x+y*y+z*z-along*along))
      // At high speed, the flyby lead reaches beyond the capture rim.
      // An inbound direct hit already has an orbit cue.
      if (body.index===BLACK_HOLE && !rig.reduced && along>0 && miss<=body.bodies[0].w) continue
      const near=1-smooth(1.68,2.84,miss)
      if (!near) continue
      // Slots get reused. Identify each encounter by its actual spawn distance.
      this.passes.set(body,body.start)
      const pan=.64*Math.tanh(x*right[0]+y*right[1]+z*right[2])
      if (body.index===BINARY) {
        const primary=body.bodies[0], axis=body.frame.elements
        const side=(primary.x+.28)*axis[0]+primary.y*axis[1]+primary.z*axis[2]
        this.sweep(key,level*near,.57*side,0,.84)
      } else this.play(key,level*near,false,pan)
    }
  }
  // The one 5.2 s take has separate loop windows for the approach and
  // the interior. Neither the entry transient nor the exit can repeat.
  solarTransit(rig,active) {
    const sun=rig.suns.nearest
    const d=sun?.meteorDistance ?? Infinity
    const wasInside=this.inSun
    this.inSun=d<=1 || (wasInside && d<1.3 && (d<1.01 || sun.eyeDistance<1))
    if (this.muted) return
    const now=this.ctx.currentTime
    const level=rig.reduced ? .32 : .56
    const voice=this.plasma
    const enabled=active && !rig.controlsLocked
    let phase
    if (enabled && this.inSun) phase='inside'
    else if (enabled && wasInside && voice?.phase==='inside') phase='exit'
    else if (enabled && d<2.16 && sun.ahead>0) phase='approach'
    else if (enabled && voice?.phase==='exit') return

    if (voice && voice.phase!==phase) {
      voice.gain.setTargetAtTime(0,now,.018)
      voice.source.stop(now+.1)
      this.plasma=null
    }
    if (!phase) return
    if (!this.plasma) {
      // Resume in the hot layer after a stop or unmute. Never replay
      // the crossing thump unless the meteor actually crosses the rim.
      const offset=phase==='inside' ? (wasInside ? 2.08 : 1.55)
        : phase==='exit' ? 4.12 : Math.max(0,(2.16-d)*1.24)
      const next=this.plasma=this.play('plasma',0,phase!=='exit',0,0,offset)
      next.phase=phase
      if (phase!=='exit') {
        next.source.loopStart=phase==='inside' ? 2.08 : 1.04
        next.source.loopEnd=phase==='inside' ? 4.12 : 1.48
      }
    }
    const gain=phase==='approach' ? level*(1-smooth(1.25,2.16,d))
      : phase==='inside' ? level*(1-.18*smooth(.75,1,d)) : level
    if (this.plasma.level!==gain) {
      this.plasma.level=gain
      this.plasma.gain.setTargetAtTime(gain,now,phase==='approach' ? .055 : .012)
    }
  }
  update(rig, motion, p) {
    this.follow(rig)
    const air=rig.pass.descent
    const active=p.running && !p.blocked
    this.solarTransit(rig,active)
    // The following body can already be crossing the frame during the return shot.
    const returning=rig.shot && rig.shot.time>=rig.shot.end-1.12
    if (active && (!rig.controlsLocked || returning)) this.flyby(rig)
    if (motion.fusion < .05) this.fused = false
    if (active && motion.fusion >= .8 && !this.fused) {
      this.fused = true
      this.play('fusion',.91)
    }
    const ring=rig.rings
    if (!ring) this.inRing=false
    else {
      // Match the inclined plane and inner / outer radii in the ring shader.
      const c=ring.bodies[0], m=ring.meteor
      const x=(m.x-c.x)/c.w, y=(m.y-c.y)/c.w, z=(m.z-c.z)/c.w
      const height=Math.abs(y+.034*Math.sign(c.x)*x+.024*z)
      const r=Math.hypot(x,y,z)
      const gap=Math.hypot(height,Math.max(1.23-r,0,r-2.35))
      if (gap>1.25) this.inRing=false
      if (active && !this.inRing && gap<.52 && height<.26) {
        this.inRing=true
        this.sweep('ring',.99,-.56*Math.sign(c.x),0,1.62)
      }
    }
    const orbit=active ? smooth(.12,1.64,motion.spaceTime)*(1-.77*air) : 0
    const capture=rig.pass.horizon
    const age=capture ? capture.time-capture.burst : 0
    const space=capture ? .29*(1-smooth(-1.35,-.72,age))+.88*smooth(.63,2.34,age)
      : rig.pass.cinematic ? .18 : .88
    this.bed('orbit',orbit*space,active ? .23 : .085)
    const turn=p.turn || 0, climb=p.climb || 0
    const bend=Math.min(1,Math.hypot(turn,climb)+.68*rig.swing.length())
    const bank=active && !rig.controlsLocked ? motion.fusion*(1-air)*bend : 0
    this.bed('bank',.72*bank,.11,.64*turn+.24*Math.tanh(rig.swing.x),.92+.19*rig.pass.intensity+.12*climb)
    const heat=active ? rig.pass.heating : 0
    this.bed('ablaze',heat,.043,0,.94+.15*heat+.13*rig.pass.intensity)
    const rock=active && rig.pass.clouds
    if (rock) {
      const c=rock.bodies[0], m=rock.meteor
      const height=Math.hypot(m.x-c.x,m.y-c.y,m.z-c.z)/c.w-1
      const left=density(rock,-.014), right=density(rock,.014)
      const mist=smooth(.021,.048,height)*(1-smooth(.246,.47,height))
      this.bed('cloud',mist*(.29+.34*(left+right)),.052,.79*(right-left),.91+.15*heat)
      if (!this.low && height<=.043) this.play('plunge',.91)
      this.low=height<.055 && (this.low || height<=.043)
    } else {
      this.low=false
      this.bed('cloud',0,.035)
    }
  }
}
