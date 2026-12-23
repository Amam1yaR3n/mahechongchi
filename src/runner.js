import * as T from 'three'
import { clamp, mix, MAX_SPEED } from './rules.js'
import { smooth } from './motion.js'
import { makeScarf } from './scarf.js'
const milk = 0xfff9e8
function joint(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
// Faceted rings allow the torso, forearms and calves to have different profiles.
function part(parent, c, rows, n = 6) {
  const vs = [],
    idx = []
  for (let j = 0; j < rows.length; j++) {
    const [y, w, d, z = 0, x = 0] = rows[j]
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2
      vs.push(x + w * Math.sin(a), y, z + d * Math.cos(a))
      const q = j * n + i,
        r = j * n + ((i + 1) % n)
      if (j) idx.push(q - n, r - n, r, q - n, r, q)
      if (i > 0 && i < n - 1) {
        if (!j) idx.push(0, i + 1, i)
        if (j === rows.length - 1) idx.push(j * n, q, q + 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vs, 3))
  g.setIndex(idx)
  const geo = g.toNonIndexed()
  geo.computeVertexNormals()
  const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color: c, side: T.DoubleSide }))
  parent.add(m)
  return m
}

const upper = 0.458,
  lower = 0.441
const blendRate = 16
const rollFraction = 0.545
// Toe of the six-sided bottom ring, relative to the ankle.
const soleDepth = 0.173,
  soleOffset = 0.079
const toe = soleOffset + soleDepth * Math.cos(Math.PI / 6)
const sole = 0.1

function placeLeg({ s, thigh, calf, foot }, hips, cycle, stance, travel, speed, effort, weight, kick, spring) {
  const landing = -0.149 - 0.034 * speed
  const push = 0.32 + 0.75 * speed
  let pitch, clearance, z
  if (cycle < stance) {
    // Flat through loading, then pivot around the toe without sliding it.
    const t = cycle / stance
    const roll = clamp(1 - (1 - t) / rollFraction)
    pitch = -push * roll * roll * (1.8 - 0.8 * roll)
    clearance = 0
    z = landing + travel * t + toe * (Math.cos(pitch) - 1) + sole * Math.sin(pitch)
  } else {
    // Match the toe's backward speed at both ends of the swing. The
    // ankle also inherits the slope (1.2) of the heel roll at toe-off.
    const u = (cycle - stance) / (1 - stance)
    const lift = Math.sin(Math.PI * u)
    const off = travel + toe * (Math.cos(push) - 1) - sole * Math.sin(push)
    const durationRatio = (1 - stance) / stance
    const velocity = travel * durationRatio
    const spin = (push * 1.2 * durationRatio) / rollFraction
    const pivot = spin * (toe * Math.sin(push) + sole * Math.cos(push))
    const smooth = u * u * (3 - 2 * u)
    z = landing + off + velocity * u - (off + velocity) * smooth
    z -= pivot * u * (1 - u) ** 3
    // Keep the heel trailing until the opposite foot lands, then drive the
    // knee through. Both offsets vanish with zero slope at ground contact.
    z -= 0.04 * lift * lift
    z += (0.05 + 0.18 * effort) * lift * Math.sin(2 * Math.PI * u) * (1.5 - u)
    // Tuck the heel early, leaving time to extend the shin before landing.
    const arc = Math.sin(Math.PI * u * (1 + 0.64 * (1 - u)))
    // Finish the extension before the heel snaps up behind the hip.
    // Fade the kick before the knee passes the other leg.
    const kick = (0.08 + 0.142 * effort) * Math.sin(Math.PI * clamp((u - 0.06) / 0.44)) ** 2
    clearance = (0.13 + 0.245 * effort) * arc * arc + kick
    z += (0.98 - 4.3 * u) * kick
    // Carry the knee high through the drive before reaching down to land.
    clearance += 0.135 * speed * Math.sin(Math.PI * clamp((u - 0.43) / 0.5)) ** 2
    pitch = -push * (1 - smooth) - spin * u * (1 - u) ** 4 - 0.47 * arc * arc * (1 - u)
  }

  // Solve in the rig's ground plane, including the lateral shift into a
  // turn. Blend ankle targets before solving so neither leg changes length.
  const rear = s < 0
  // Stand with both soles flat, a little under shoulder width apart.
  pitch *= weight
  let ankle = mix(-s * .045, z, weight)
  let liftOff = weight * clearance
  if (kick) {
    // The rear leg extends through the toe while the opposite knee drives
    // up. Blend the targets before IK so the bones keep their length.
    ankle = mix(ankle, rear ? .755 - .055*spring : -.32 - .095*spring, kick)
    pitch = mix(pitch, rear ? -1.19 : -.24, kick)
    liftOff = mix(liftOff, rear ? .034 + .12*spring : .33 + .066*spring, kick)
  }
  const height = Math.max(.085, hips.position.y - sole * Math.cos(pitch) + toe * Math.sin(pitch) - liftOff)
  const lateral =
    mix(mix(s * .228, s * (0.094 + 0.13 * clearance), weight), s * (rear ? .285 : .34), kick) -
    hips.position.x -
    thigh.position.x * Math.cos(hips.rotation.y)
  // Draw the heel in as it rises. A fixed sideways offset at hip height
  // would rotate the knee outward, especially on the outside of a bend.
  const offset = (lateral * height) / Math.hypot(height, liftOff * .85)
  const depth = -ankle - thigh.position.x * Math.sin(hips.rotation.y)
  // Open the leading knee past the ribs without moving the shoe target.
  const yaw = rear ? 0 : -.48 * kick
  const sin = Math.sin(yaw), cos = Math.cos(yaw)
  const x = offset * cos + depth * sin
  const forward = depth * cos - offset * sin
  const down = Math.hypot(x, height)
  const roll = Math.atan2(x, height)
  // Ease into extension before the knee locks at full reach.
  const reach = Math.hypot(down, forward)
  const runningLength = reach < .86 ? reach : .86 + .028 * Math.tanh((reach - .86) / .028)
  // Keep the standing leg nearly straight without lifting the heel.
  const length = mix(Math.min(reach, upper + lower - .003), runningLength, smooth(0, .18, weight))
  const bend = Math.acos(
    clamp((length * length - upper * upper - lower * lower) / (2 * upper * lower), -1, 1),
  )
  const lift = Math.atan2(forward, down) + Math.atan2(lower * Math.sin(bend), upper + lower * Math.cos(bend))
  thigh.rotation.set(lift, yaw - hips.rotation.y, roll, 'YZX')
  calf.rotation.x = -bend
  foot.rotation.set(bend - lift, 0, -roll)
  foot.rotateY(-yaw - s * .12 * (1-weight) * (1-kick))
  foot.rotateX(pitch)
}

// The waist and thighs share edges. Blend their rotations near the joints
// so the runner can lean and lift a knee without exposing a separate hip piece.
function makeTrunk(hips, body, limbs, material) {
  const points = [],
    faces = []
  function point(bone, x, y, z, weight = 1) {
    return points.push({ bone, weight, local: new T.Vector3(x, y, z) }) - 1
  }
  function ring(bone, y, width, depth, weight) {
    return Array.from({ length: 6 }, (_, i) => {
      const angle = ((i + 0.5) * Math.PI) / 3
      return point(bone, width * Math.sin(angle), y, depth * Math.cos(angle), weight)
    })
  }
  function join(lo, hi) {
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6
      faces.push(lo[i], lo[j], hi[j], lo[i], hi[j], hi[i])
    }
  }
  const waist = ring(body, 0.013, 0.184, 0.116, 0.42)
  let last = waist
  for (const [y, w, d] of [
    [0.176, 0.169, 0.129],
    [0.465, 0.301, 0.17],
    [0.532, 0.302, 0.146],
    [0.598, 0.116, 0.102],
  ]) {
    const next = ring(body, y, w, d)
    join(last, next)
    last = next
  }
  for (let i = 1; i < 5; i++) faces.push(last[0], last[i], last[i + 1])
  const back = point(hips, 0, -0.048, 0.091)
  const front = point(hips, 0, -0.048, -0.091)
  const center = point(hips, 0, -0.088, 0)
  faces.push(waist[5], back, waist[0], waist[2], front, waist[3])
  for (const { thigh, s } of limbs) {
    const root =
      s > 0
        ? [back, waist[0], waist[1], waist[2], front, center]
        : [back, center, front, waist[3], waist[4], waist[5]]
    const mid = ring(thigh, -0.151, 0.111, 0.119, 0.78)
    const knee = ring(thigh, -0.483, 0.068, 0.073)
    join(mid, root)
    join(knee, mid)
    for (let i = 1; i < 5; i++) faces.push(knee[0], knee[i + 1], knee[i])
  }
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(points.length * 3), 3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array(points.length * 3), 3)
  const color = new T.Color(milk)
  for (let i = 0; i < points.length; i++) colors.setXYZ(i, color.r, color.g, color.b)
  geometry.setIndex(faces)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', colors)
  const mesh = new T.Mesh(geometry, material)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 0.75)
  mesh.name = 'trunk'
  hips.add(mesh)
  const p = new T.Vector3()
  function update() {
    for (let i = 0; i < points.length; i++) {
      const { bone, weight, local } = points[i]
      p.copy(local)
      if (bone !== hips)
        p.applyQuaternion(bone.quaternion)
          .lerp(local, 1 - weight)
          .add(bone.position)
      position.setXYZ(i, p.x, p.y, p.z)
    }
    position.needsUpdate = true
  }
  update()
  return update
}

export function makeRunner(scene, accessory = makeScarf) {
  const rig = joint(scene),
    hips = joint(rig),
    body = joint(hips)
  const head = joint(body, 0, 0.62, -0.032)
  part(body, milk, [
    [0.55, 0.082, 0.082],
    [0.714, 0.081, 0.081],
  ])
  part(
    head,
    milk,
    [
      [0.012, 0.081, 0.093, -0.031],
      [0.102, 0.146, 0.146, -0.008],
      [0.24, 0.141, 0.14],
      [0.297, 0.085, 0.094, 0.007],
    ],
    8,
  )
  const limbs = []
  for (const s of [-1, 1]) {
    const thigh = joint(hips, s * 0.105, 0),
      calf = joint(thigh, 0, -upper),
      foot = joint(calf, 0, -lower),
      arm = joint(body, s * 0.268, 0.49),
      elbow = joint(arm, 0, -0.32)
    part(calf, milk, [
      [-0.46, 0.056, 0.06],
      [-0.22, 0.081, 0.09, 0.019],
      [-0.119, 0.089, 0.099, 0.019],
      [0.029, 0.068, 0.071],
    ])
    part(foot, milk, [
      [-sole, 0.086, soleDepth, -soleOffset],
      [-0.023, 0.081, 0.16, -0.069],
      [0.065, 0.058, 0.074, 0.005],
    ])
    part(arm, milk, [
      [-0.321, 0.052, 0.052],
      [-0.082, 0.102, 0.101],
      [0.016, 0.114, 0.108],
      [0.068, 0.067, 0.072],
    ])
    part(elbow, milk, [
      [-0.387, 0.06, 0.057],
      [-0.316, 0.074, 0.073],
      [-0.271, 0.054, 0.057],
      [-0.088, 0.079, 0.078],
      [0.015, 0.068, 0.07],
      [0.043, 0.04, 0.045],
    ])
    limbs.push({ s, thigh, calf, foot, arm, elbow })
  }
  const trim = accessory({ rig, body, limbs, part })
  // Bake all rigid pieces sharing a bone into one colored mesh.
  const bones = []
  rig.traverse((o) => {
    if (o.isGroup) bones.push(o)
  })
  const mat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })
  const energy = { value: 0 }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.energy = energy
    shader.fragmentShader =
      'uniform float energy;\n' +
      shader.fragmentShader.replace(
        '#include <colorspace_fragment>',
        `// The speed pass stores display colours, even offscreen during a rewind.
       gl_FragColor=sRGBTransferOETF(gl_FragColor);
       float rim = pow(1.-abs(normal.z),1.55);
       float k = dot(normal,normalize(vec3(.6,.8,-.1)))*.5+.5;
       vec3 glow = vec3(.01,.12,.26) + vec3(.03,.66,.72)*k;
       glow += rim*vec3(.22,.92,1.1) + vColor.r*vec3(.04,.38,.45);
       glow += vec3(.82,.13,.52)*pow(max(0.,-normal.x),4.);
       if(vColor.g<.1) glow=vec3(.82,.12,.18);
       gl_FragColor.rgb=mix(gl_FragColor.rgb,glow*1.22,energy);`,
      )
  }
  for (const bone of bones) {
    const pos = [],
      colors = []
    for (const child of [...bone.children]) {
      if (!child.isMesh || bone === rig) continue
      child.updateMatrix()
      const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry
      geo.applyMatrix4(child.matrix)
      pos.push(...geo.attributes.position.array)
      for (let i = 0; i < geo.attributes.position.count; i++) colors.push(...child.material.color.toArray())
      bone.remove(child)
      geo.dispose()
      child.material.dispose()
    }
    if (!pos.length) continue
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    bone.add(new T.Mesh(g, mat))
  }
  const updateTrunk = makeTrunk(hips, body, limbs, mat)
  let phase = 0,
    planted = false,
    weight = 0,
    clock = 0
  return {
    rig,
    energy,
    // The two half cycles start on opposite feet, even after a midair stride.
    get stepSide() { return phase < .5 ? 0 : 1 },
    // Emit from the lower back and the two heel caps after posing the legs.
    // Keep these world-space offsets separate from the long-distance path.
    wakeSources(points) {
      body.updateWorldMatrix(true, false)
      for (let i = 0; i < 2; i++) {
        const { s, foot } = limbs[i]
        foot.updateWorldMatrix(true, false)
        points[i].set(.124 * s, .055, .079).applyMatrix4(body.matrixWorld).sub(rig.position)
        points[i + 2].set(0, -.03, .055).applyMatrix4(foot.matrixWorld).sub(rig.position)
      }
      return planted ? (phase < .5 ? 1 : 0) : -1
    },
    // Sample the actual left toe before moving the rig on a restart.
    pushOffPoint(out) {
      const foot = limbs[0].foot
      foot.updateWorldMatrix(true, false)
      return out.set(0, -sole, -toe).applyMatrix4(foot.matrixWorld)
    },
    // Use the supporting shoe's sole, shifting to the toe as the heel lifts.
    footContact(out) {
      if (!planted) return false
      const foot = limbs[phase < .5 ? 1 : 0].foot
      foot.updateWorldMatrix(true, false)
      const tip = foot.matrixWorld.elements[9] > .04
      out.set(0, -sole, tip ? -toe : -soleOffset).applyMatrix4(foot.matrixWorld)
      return true
    },
    reset() {
      planted = false
      clock = weight = phase = energy.value = 0
      trim.reset()
    },
    animate(dt, running, v, turn, bump, _time, motion, reduced = false, aspect = 1, drivePose = false) {
      clock += dt
      const previous = weight
      weight = mix(weight, +running, 1 - Math.exp(-dt * blendRate))
      // Reach full stride early, but keep accelerating all the way into space.
      const speed = clamp((v - 1.8) / 6),
        power = clamp(v / 70),
        rush = clamp((v - 8) / (MAX_SPEED - 8)),
        effort = 0.72 * speed + 0.28 * power
      // One cycle covers two footfalls. Integrate the blend over the frame so
      // starting up at 30 and 120 Hz leads to the same supporting foot.
      const strideRate = 1.32 + 0.46 * speed + 0.36 * power
      const cadence = strideRate + 5 * rush
      // Keep the same stride in midair. Only ground contact triggers a footfall.
      const air = motion?.clearance > 0
      const advance = cadence * (dt * Number(running) + (previous - weight) / blendRate)
      const next = phase + advance
      const step = running && !air && Math.floor(next * 2) !== Math.floor(phase * 2)
      phase = weight < 0.001 ? 0 : next % 1

      // Speed up the whole cycle, keeping the fraction spent on the ground
      // fixed once the virtual stride has reached its limit.
      const travel = 0.552 + 0.452 * speed
      const stance = (travel * strideRate) / clamp(v, 1.8, 7.8 + 1.6 * power)
      planted = running && !air && phase % .5 < stance
      const angle = 2 * Math.PI * phase
      const support = Math.cos(angle - Math.PI * stance)
      const bounce = (1 - support * support) * (reduced ? 0.6 : 1)
      const twist = Math.cos(angle + 0.72)
      const sway = reduced ? 0.45 : 1
      const rest = 1 - weight
      const scuff = motion?.scuff ?? 0
      const active = !reduced && !air && (scuff || (drivePose && motion?.launch))
      const time = active ? motion.launchAge : 1
      // The leg drives first. Let the chest and hands follow through the
      // recoil, then blend back into the still-running gait clock.
      const driveIn = smooth(0, .033, time)
      const spring = smooth(.033, .095, time)
      const strength = scuff ? .23+.53*scuff : 1
      const release = 1 - smooth(.065, .18-.052*rush, time)
      const kick = driveIn * release * strength
      const swingOut = smooth(0, .048, time) * release * strength
      // A flying start keeps its stride phase. Lower the shoulders into
      // the pressure front and drive the arms through the next strides.
      const braceAtSpeed = running && !reduced && !air ? motion?.charge ?? 0 : 0
      const surge = running && !reduced && !air ? motion?.surge ?? 0 : 0
      // Let the collar rise with a slow breath while both shoes stay planted.
      const breath = reduced ? 0 : Math.sin(clock * 1.8)
      hips.position.y = mix(
        .977,
        0.915 - 0.032 * speed + (0.038 + 0.008 * speed) * bounce,
        weight,
      ) + (.095*spring-.122) * kick - .09 * braceAtSpeed
      hips.position.x = weight * (0.115 * turn + 0.015 * support * sway) - .014 * rest + .046 * kick
      hips.rotation.y = weight * (0.05 + 0.045 * effort) * twist * sway - .035 * rest + .21 * kick

      // Counter-rotate the shoulders and keep the gaze level through each stride.
      const drive = 0.32 + 0.25 * speed + 0.13 * power + 0.23 * rush
      const lean = drive + (0.5 - bounce) * 0.055 * sway + .20 * braceAtSpeed + .11 * surge
      // Accelerate through the passing pose and brake into each reversal.
      const stroke = Math.cos(angle + 0.87)
      const sweep = stroke * (1 + (0.11 * effort + 0.06 * rush) * (1 - stroke * stroke))
      const lag = 0.16 * Math.sin(angle + 0.87)
      const tuck = sweep ** 4
      body.rotation.set(
        mix(mix(.043 + .009 * breath, -lean, weight), -1.09+.18*spring, kick) + .46 * bump,
        mix(rest * .045 - weight * (.12 + .1 * effort) * sweep * sway,
          -.33, swingOut) - hips.rotation.y,
        weight * ((.022 * support + .052 * sweep) * sway - .24 * turn) - .014 * rest + .40 * swingOut,
        'YXZ',
      )
      head.rotation.set(
        -body.rotation.x * .8 + .052 * rest * (1-kick),
        -(hips.rotation.y + body.rotation.y) * 0.76,
        -body.rotation.z * 0.5,
      )
      for (const limb of limbs) {
        const { s, arm, elbow } = limb
        const cycle = (phase + (s < 0 ? 0.5 : 0)) % 1
        placeLeg(limb, hips, cycle, stance, travel, speed, effort, weight, kick, spring)

        const swing = -s * sweep
        // Drive forward harder without lifting the rear elbow above the shoulder.
        const back = Math.max(0, -swing)
        const forward = Math.max(0, swing)
        const bank = s * turn * back * back
        const pump = -0.28 + (0.69 + 0.37 * effort + .16 * surge) * swing + 0.13 * rush * forward ** 2 - 0.06 * bank
        const passing = 1 - swing * swing
        const room = passing * effort * (0.055 + 0.18 * Math.max(0, -s * turn))
        const ready = mix(-.22 - s*.035 - .012*breath, pump + lean, weight)
        arm.rotation.x = mix(ready, .79-1.46*s, swingOut)
        arm.rotation.z = s * mix(mix(.16, .275 - .14 * swing + .15 * bank + room, weight), .52+.02*s, swingOut)
        // Open through the passing pose, then tuck hardest at the rear.
        // Let the outside hand clear the raised thigh when banking.
        const curl = 1.24 + 0.11 * effort + (0.485 - 0.045 * swing) * tuck - s * lag
        const clearance = (0.12 + 0.07 * rush) * Math.max(0, -bank)
        elbow.rotation.x = mix(mix(.29, curl, weight), 1.01-.49*s, swingOut)
        elbow.rotation.z = -s * mix(.112, .145 + .15 * tuck - clearance, weight)
      }
      updateTrunk()
      trim.update(dt, weight, v, turn, motion, reduced, aspect)
      return step
    },
  }
}
