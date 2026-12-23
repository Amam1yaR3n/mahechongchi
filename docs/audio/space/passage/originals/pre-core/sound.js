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

// All sounds are recorded samples. Keep their envelopes in flight coordinates
// so turning away, pausing or taking an oblique route needs no timeline seek.
export class PassageSound {
  constructor(ctx, out, samples, decode) {
    this.ctx = ctx
    this.out = out
    this.bank = {}
    for (const [key, bytes] of Object.entries(samples)) this.bank[key] = decode(ctx, bytes, 1)[0]
    this.muted = false
    this.voices = new Set()
    this.loops = new Map()
    this.passes = new Map()
  }
  play(key, level, loop=false, pan=0, delay=0) {
    if (this.muted) return
    const source = this.ctx.createBufferSource()
    const gain = this.ctx.createGain()
    source.buffer = this.bank[key]
    source.loop = loop
    gain.gain.value = level
    const stereo=(loop || pan) && this.ctx.createStereoPanner?.()
    source.connect(gain)
    if (stereo) {
      stereo.pan.value=pan
      gain.connect(stereo).connect(this.out)
    } else gain.connect(this.out)
    this.voices.add(source)
    source.onended = () => {
      this.voices.delete(source)
      source.disconnect()
      gain.disconnect()
      if (stereo) stereo.disconnect()
    }
    source.start(this.ctx.currentTime+delay)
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
    // Advance the event thresholds while muted. Only a new run resets them.
    if (!reset) return
    this.passes.clear()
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
    this.side=0
    this.hit=hit
    this.previous=-1
    this.penetration=0
    this.play('impact',(.69+.22*hit.incidence)*(hit.delay ? 1 : .77))
    if (hit.delay) this.play('wave',.85,false,0,.075)
  }
  burst(hit) {
    this.play('burst',.81+.14*hit.incidence)
    this.play('shock',.71,false,0,.055)
    this.sweep('fallout',.91,-.69*this.side,.16,1.45)
  }
  follow(rig) {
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
    if (this.penetration<.6 && hit.progress>=.6) this.play('branches',.86*scale,false,.34*side)
    if (hit.exited && this.previous<hit.exitTime) {
      this.play('breakout',1.08,false,.52*side)
      this.play('strain',.94)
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
  update(rig, motion, p) {
    this.follow(rig)
    const air=rig.pass.descent
    const active=p.running && !p.blocked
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
    this.bed('orbit',orbit*(rig.pass.cinematic ? .18 : .88),active ? .23 : .085)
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
