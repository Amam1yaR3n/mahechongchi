import * as T from 'three'
import { clamp, mix } from './rules.js'

// Two strips in one draw. Vertices are in runner coordinates, so the tips
// aren't rigidly rotated by each shoulder swing.
export function ribbonPair(rig, n = 10) {
  const geo = new T.BufferGeometry(),
    indices = []
  const pos = new T.BufferAttribute(new Float32Array((n + 1) * 12), 3).setUsage(T.DynamicDrawUsage)
  const colors = []
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i <= n; i++) {
      const j = 2 * (k * (n + 1) + i)
      if (i < n) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
      const t = i / n
      const color = new T.Color(k ? 0xde1925 : 0xff2817).lerp(new T.Color(k ? 0xff3120 : 0xff681e), t ** 3)
      colors.push(...color.toArray(), ...color.toArray())
    }
  }
  geo.setIndex(indices)
  geo.setAttribute('position', pos)
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const tail = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
  tail.name = 'wind'
  tail.frustumCulled = false
  rig.add(tail)
  return {
    n,
    point(k, i, x, y, z, h, slant = 0) {
      const j = 2 * (k * (n + 1) + i)
      pos.setXYZ(j, x - slant, y + h, z)
      pos.setXYZ(j + 1, x + slant, y - h, z + 0.008)
    },
    commit() {
      pos.needsUpdate = true
    },
  }
}

// The cloth and its luminous edges use the same pair of unbroken strips.
// Sample more densely near the tips, which are closest to the chase camera.
const N = 56
function silk(rig) {
  const geo = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array((N + 1) * 12), 3).setUsage(T.DynamicDrawUsage)
  const fold = new T.BufferAttribute(new Float32Array((N + 1) * 4), 1).setUsage(T.DynamicDrawUsage)
  const uv = [],
    index = []
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i <= N; i++) {
      const j = (k * (N + 1) + i) * 2
      uv.push(-1, i / N, 1, i / N)
      if (i < N) index.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
    }
  }
  geo.setIndex(index)
  geo.setAttribute('position', positions)
  geo.setAttribute('fold', fold)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const power = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { power },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    vertexShader: `
      attribute float fold;
      varying vec2 st;
      varying float twist;
      void main(){
        st=uv;
        twist=fold;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      varying float twist;
      uniform float power;
      void main(){
        float u=st.y;
        float heat=power*smoothstep(0.,.78,u);
        float d=abs(st.x);
        // The centre of the cloth warms up before the feathered edges.
        float edge=mix(.89,.31,heat)*(1.-.32*u*(1.-heat));
        float aa=min(.15,fwidth(d)*.6)+.018+.09*heat;
        float cloth=1.-smoothstep(edge-aa,edge+aa,d);
        float glint=exp(-16.*(st.x-.26*twist)*(st.x-.26*twist));
        float shade=.87+.21*twist+.13*glint+.09*st.x;
        vec3 silk=vec3(shade,.053+.037*twist,.048)*(.95+.05*st.x*twist);
        float core=exp(-d*d*41.);
        vec3 light=vec3(1.,.042,.06)+vec3(.0,.72,.46)*core*(.88+.12*twist);
        vec3 rgb=mix(silk, light, sqrt(heat));
        float halo=heat*.68*exp(-5.*d*d)*(1.-smoothstep(.7,1.,d));
        float fade = 1.-smoothstep(mix(.97,.69,power),1.,u);
        gl_FragColor=vec4(rgb,fade*max(cloth,halo));
      }`,
  })
  const ribbon = new T.Mesh(geo, material)
  ribbon.name = 'wind'
  ribbon.renderOrder = 2
  ribbon.frustumCulled = false
  rig.add(ribbon)
  return { positions, fold, power }
}

// A fixed-rate delay line transports the runner's motion and the pressure
// fluctuations at the collar. Fractional sampling avoids steps at low FPS.
const HZ = 120,
  SIZE = 128
function history() {
  const samples = new Float32Array(SIZE)
  let head = 0
  return {
    reset(value) {
      samples.fill(value)
      head = 0
    },
    push(value) {
      head = (head + 1) % SIZE
      samples[head] = value
    },
    at(age) {
      const t = age * HZ
      const j = (head - Math.floor(t) + SIZE) % SIZE
      return mix(samples[j], samples[(j + SIZE - 1) % SIZE], t - Math.floor(t))
    },
  }
}

export function makeScarf({ rig, body, part }) {
  part(
    body,
    0xff321c,
    [
      [0.544, 0.118, 0.13],
      [0.599, 0.167, 0.154],
      [0.647, 0.135, 0.139],
    ],
    8,
  )
  const { positions, fold, power } = silk(rig)
  const anchor = new T.Vector3(),
    last = new T.Vector3()
  const sx = history(),
    sy = history(),
    steer = history(),
    gust = history(),
    eddy = history(),
    roll = history()
  let remainder = 0,
    elapsed = 0,
    speed = 0,
    wind = 0,
    bend = 0,
    initialized = false
  const curve = Array.from({ length: N + 1 }, () => new T.Vector3())
  const widths = new Float32Array(N + 1)
  const smooth = curve.map(() => new T.Vector3())
  return {
    reset() {
      initialized = false
      remainder = elapsed = speed = wind = bend = power.value = 0
    },
    update(dt, weight, v, turn, motion, reduced, aspect) {
      if (initialized && !dt) return
      const drive = motion?.drive ?? weight,
        wall = motion?.rise ?? 0
      const target = drive * (0.37 + 0.63 * Math.sqrt(clamp(v / 100))) * (1 - 0.6 * wall)
      const compact = clamp((0.84 - aspect) / 0.44)
      const damp = reduced ? 0.2 : 1
      body.updateMatrix()
      body.parent.updateMatrix()
      anchor.set(0, 0.601, 0.126).applyMatrix4(body.matrix).applyMatrix4(body.parent.matrix)
      if (!initialized) {
        last.copy(anchor)
        sx.reset(anchor.x)
        sy.reset(anchor.y)
        for (const h of [steer, gust, eddy, roll]) h.reset(0)
        initialized = true
      }
      remainder += dt
      while (remainder >= 1 / HZ) {
        remainder -= 1 / HZ
        const alpha = 1 - remainder / dt
        wind = mix(wind, target, 1 - Math.exp(-(target > wind ? 10 : 6) / HZ))
        speed = mix(speed, drive * clamp(v / 114) * (1 - wall), 1 - Math.exp(-8 / HZ))
        bend = mix(bend, drive * turn, 1 - Math.exp(-14 / HZ))
        sx.push(mix(sx.at(0), mix(last.x, anchor.x, alpha), 0.18))
        sy.push(mix(sy.at(0), mix(last.y, anchor.y, alpha), 0.13))
        steer.push(bend)
        // Air moves faster at speed. A broad gust hits both strips, while
        // shorter ripples and torsion travel at different rates.
        elapsed += (reduced ? 2.5 : 3.2 + 10 * wind + 8 * speed) / HZ
        const p = elapsed
        gust.push(0.72 * Math.sin(p + 0.64 * Math.sin(0.37 * p)) + 0.28 * Math.sin(1.72 * p + 0.63))
        eddy.push(0.65 * Math.sin(1.44 * p + 0.69 * Math.sin(0.52 * p)) + 0.35 * Math.sin(0.83 * p + 1.8))
        roll.push(Math.sin(p * 1.18 + 0.88 * Math.sin(p * 0.31)))
      }
      last.copy(anchor)
      const a = clamp((speed - 0.1) / 0.51)
      const heat = a * a * (3 - 2 * a)
      power.value = heat * (reduced ? 0.55 : 1)
      const range = motion?.range ?? 8,
        tight = motion?.tight ?? 0
      const room = (1 - 0.31 * compact) * (1 - 0.21 * tight)
      // Keep the glowing edges from breaking into dots at long camera ranges.
      const edgeScale = Math.sqrt(motion?.pullback ?? 1)
      const reach =
        range * (0.47 + 0.41 * Math.sqrt(speed)) * (1 - 0.085 * compact - 0.14 * tight) * (reduced ? 0.79 : 1)
      const unfurl = clamp(speed / 0.46)
      const extend = unfurl * unfurl * (3 - 2 * unfurl)
      const split = room * (0.18 * (1 - wind) + 0.075 + 0.28 * extend + 0.16 * heat)
      const sway = (reduced ? 0.48 : 1.38) * wind * room
      for (let k = 0; k < 2; k++) {
        const side = k ? 1 : -1
        const cloth = (k ? 0.2 : 0.29) + (k ? 1.6 : 2.12) * wind
        const depth = mix(cloth, reach * (k ? 0.943 : 1) - anchor.z, extend)
        const drop = mix(k ? 0.37 : 0.54, 0.32 + 0.17 * speed, wind)
        const transit = (0.52 - 0.12 * speed) * (k ? 0.91 : 1)
        for (let i = 0; i <= N; i++) {
          const t = i / N
          const u = t + wind * 0.49 * t * (1 - t)
          const age = transit * u
          const offset = Math.max(0, age - remainder)
          const delay = 1 - (1 - u) ** 5
          const trailX = mix(anchor.x, sx.at(offset), delay)
          const trailY = mix(anchor.y, sy.at(offset), delay)
          const flow = gust.at(offset)
          const shear = eddy.at(offset * (k ? 1.05 : 0.85))
          const twist = roll.at(offset * 1.08) * side
          const strength = damp * u * (1.4 - 0.4 * u)
          const buffet = strength * (0.028 + 0.062 * wind + 0.055 * heat)
          const dx = buffet * (0.74 * flow + 0.54 * side * shear)
          const dy = buffet * (0.29 * shear + 0.17 * side * flow + 0.115 * twist)
          const trailTurn = steer.at(offset * 0.58)
          const sweep = sway * u * (0.32 + 0.68 * u) * trailTurn * (k ? 0.9 : 1)
          const x = trailX + side * (0.027 + split * u * (0.78 + 0.22 * u)) - sweep + dx
          const y = mix(trailY, 1.54, u * 0.68) - drop * u + dy
          const z = anchor.z + depth * u + 0.012 * k
          curve[i].set(x, y, z)
          const turnOver = (0.76 * twist + 0.24 * shear) * damp * (0.34 + 0.66 * u)
          const j = (k * (N + 1) + i) * 2
          fold.setX(j, turnOver)
          fold.setX(j + 1, turnOver)
          const taper = 1 - (0.86 - 0.38 * heat) * t ** 1.65
          widths[i] =
            (k ? 0.059 : 0.074) * (1 + 2.15 * heat * t * t) * taper * (1 - 0.78 * turnOver * turnOver) *
            mix(1, edgeScale, heat)
        }
        // Suppress tight creases from individual footfalls without moving
        // the knot or the free tip. Smooth positions before taking tangents.
        for (let i = 0; i <= N; i++) {
          const d = Math.min(i, N - i, 3)
          smooth[i]
            .copy(curve[i])
            .multiplyScalar(0.4)
            .addScaledVector(curve[i - d], 0.3)
            .addScaledVector(curve[i + d], 0.3)
        }
        // Rotate the width with the local tangent, keeping the fabric visible
        // from behind even as the runner cuts across the camera.
        for (let i = 0; i <= N; i++) {
          const p = smooth[i],
            before = smooth[Math.max(0, i - 3)],
            after = smooth[Math.min(N, i + 3)]
          const dx = after.x - before.x,
            dy = after.y - before.y,
            dz = after.z - before.z
          const tilt = Math.atan2(-dx, Math.max(0.16 * dz, 0.26 * dz - dy))
          const w = widths[i],
            hw = w * Math.cos(tilt),
            hh = w * Math.sin(tilt)
          const j = (k * (N + 1) + i) * 2
          positions.setXYZ(j, p.x - hw, p.y + hh, p.z)
          positions.setXYZ(j + 1, p.x + hw, p.y - hh, p.z)
        }
      }
      positions.needsUpdate = fold.needsUpdate = true
    },
  }
}
