import * as T from 'three'
import { clamp, mix } from '../../src/rules.js'
const ink = 0x182137,
  black = 0x101628,
  skin = 0xc37550,
  red = 0xff3b18,
  rust = 0xac2019,
  bright = 0xff7c24,
  white = 0xfff3d6,
  hair = 0x201829
function joint(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
// Faceted rings allow the torso, forearms and calves to have different profiles.
function part(parent, c, rows, n = 8) {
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
function band(p, c, y1, y2, r, d = r, z = 0) {
  return part(p, c, [
    [y1, r, d, z],
    [y2, r, d, z],
  ])
}
export function makeRunner(scene) {
  const rig = joint(scene),
    hips = joint(rig),
    body = joint(hips)
  part(hips, black, [
    [-0.115, 0.183, 0.134],
    [0.04, 0.175, 0.124],
    [0.12, 0.151, 0.105],
  ])
  part(body, red, [
    [0, 0.179, 0.132],
    [0.06, 0.204, 0.15, 0.015],
    [0.21, 0.173, 0.12],
    [0.41, 0.249, 0.151],
    [0.53, 0.28, 0.132],
    [0.59, 0.122, 0.106],
  ])
  band(body, ink, 0.015, 0.057, 0.202, 0.15, 0.005)
  band(body, rust, 0.064, 0.091, 0.202, 0.153, 0.01)
  part(body, ink, [
    [0.397, 0.25, 0.154],
    [0.515, 0.288, 0.145],
    [0.595, 0.155, 0.1],
  ])
  part(body, rust, [
    [0.391, 0.081, 0.069, 0.145],
    [0.494, 0.218, 0.1, 0.112],
    [0.61, 0.177, 0.14, 0.051],
  ])
  part(body, red, [
    [0.423, 0.09, 0.064, 0.157],
    [0.51, 0.212, 0.118, 0.115],
    [0.616, 0.183, 0.16, 0.05],
  ])
  const badge = new T.Shape()
  badge.moveTo(0.045, 0.375)
  badge.lineTo(-0.068, 0.241)
  badge.lineTo(-0.009, 0.241)
  badge.lineTo(-0.054, 0.134)
  badge.lineTo(0.078, 0.283)
  badge.lineTo(0.012, 0.283)
  badge.closePath()
  const sign = new T.Mesh(
    new T.ShapeGeometry(badge),
    new T.MeshBasicMaterial({ color: 0xfff7ce, side: T.DoubleSide }),
  )
  sign.position.z = 0.155
  body.add(sign)
  band(body, skin, 0.52, 0.685, 0.08)
  const head = joint(body, 0, 0.62, -0.032)
  part(head, skin, [
    [0.008, 0.09, 0.105, -0.028],
    [0.1, 0.129, 0.136],
    [0.24, 0.13, 0.14],
    [0.277, 0.081, 0.085],
  ])
  for (const s of [-1, 1]) band(joint(head, 0.119 * s, 0.1), skin, -0.03, 0.042, 0.029)
  part(head, hair, [
    [0.076, 0.09, 0.088, 0.048],
    [0.164, 0.153, 0.159],
    [0.27, 0.161, 0.167],
    [0.326, 0.073, 0.105, 0.027],
  ])
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4
    part(
      head,
      i % 2 ? hair : 0x302335,
      [
        [0.19, 0.077, 0.086, 0.065 * Math.cos(a), 0.086 * Math.sin(a)],
        [0.27, 0.063, 0.081, 0.083 * Math.cos(a), 0.101 * Math.sin(a)],
        [0.33 + 0.035 * Math.sin(a), 0.001, 0.001, 0.095 * Math.cos(a) + 0.08, 0.147 * Math.sin(a) - 0.016],
      ],
      5,
    )
  }
  band(head, red, 0.15, 0.192, 0.16, 0.175)
  const tails = []
  for (let i = 0; i < 2; i++) {
    let p = joint(head, -0.103, 0.165, 0.127)
    const segs = []
    for (let j = 0; j < 6; j++) {
      p = joint(p, 0, 0, j ? 0.089 : 0)
      segs.push(p)
      const w = (i ? 0.024 : 0.038) * (1 - j * 0.088)
      const m = new T.Mesh(
        new T.BoxGeometry(0.018, w * 2, 0.1),
        new T.MeshLambertMaterial({ color: i ? rust : red }),
      )
      p.add(m)
      m.position.z = 0.045
    }
    tails.push(segs)
  }
  const limbs = []
  for (let s of [-1, 1]) {
    const thigh = joint(hips, s * 0.105, 0),
      calf = joint(thigh, 0, -0.458),
      foot = joint(calf, 0, -0.441)
    part(thigh, ink, [
      [-0.47, 0.066, 0.071],
      [-0.32, 0.091, 0.092],
      [-0.19, 0.117, 0.128],
      [-0.065, 0.111, 0.128],
      [0.014, 0.093, 0.087],
    ])
    part(thigh, 0x272940, [
      [-0.264, 0.12, 0.129],
      [-0.12, 0.127, 0.145],
      [0.008, 0.111, 0.122],
    ])
    band(thigh, black, -0.279, -0.245, 0.123, 0.132)
    band(thigh, s === 1 ? red : 0x444864, -0.249, -0.228, 0.123, 0.135)
    part(calf, black, [
      [-0.457, 0.05, 0.053],
      [-0.24, 0.064, 0.073, 0.018],
      [-0.116, 0.084, 0.092, 0.021],
      [0.026, 0.063, 0.075],
    ])
    band(calf, 0x353a51, -0.372, -0.305, 0.069)
    band(calf, white, -0.358, -0.338, 0.071)
    part(foot, red, [
      [-0.068, 0.086, 0.16, -0.076],
      [0.005, 0.081, 0.146, -0.06],
      [0.078, 0.066, 0.082, 0.004],
    ])
    band(foot, white, -0.087, -0.051, 0.09, 0.174, -0.077)
    band(foot, ink, -0.1, -0.085, 0.086, 0.17, -0.077)
    band(foot, bright, -0.019, 0.031, 0.083, 0.073, 0.024)
    const arm = joint(body, s * 0.25, 0.49),
      elbow = joint(arm, 0, -0.32)
    part(arm, skin, [
      [-0.346, 0.052, 0.056],
      [-0.14, 0.079, 0.085],
      [0, 0.081, 0.101],
      [0.067, 0.046, 0.071],
    ])
    part(arm, black, [
      [-0.143, 0.088, 0.093],
      [0, 0.101, 0.111],
      [0.064, 0.073, 0.079],
    ])
    band(arm, red, -0.156, -0.127, 0.091, 0.096)
    part(elbow, skin, [
      [-0.294, 0.041, 0.048],
      [-0.086, 0.066, 0.071],
      [0.014, 0.054, 0.06],
    ])
    band(elbow, ink, -0.317, -0.207, 0.058, 0.063)
    band(elbow, bright, -0.24, -0.22, 0.06, 0.067)
    part(elbow, ink, [
      [-0.397, 0.044, 0.042],
      [-0.357, 0.064, 0.073],
      [-0.305, 0.052, 0.059],
    ])
    limbs.push({ s, thigh, calf, foot, arm, elbow })
  }
  // Bake all rigid pieces sharing a bone into one colored mesh.
  const bones = []
  rig.traverse((o) => {
    if (o.isGroup) bones.push(o)
  })
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const energy = { value: 0 }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.energy = energy
    shader.fragmentShader = 'uniform float energy;\n' + shader.fragmentShader.replace(
      '#include <colorspace_fragment>',
      `#include <colorspace_fragment>
       float rim = pow(1.-abs(normal.z),1.55);
       float k = dot(normal,normalize(vec3(.6,.8,-.1)))*.5+.5;
       vec3 glow = vec3(.01,.12,.26) + vec3(.03,.66,.72)*k;
       glow += rim*vec3(.22,.92,1.1) + vColor.r*vec3(.04,.38,.45);
       glow += vec3(.82,.13,.52)*pow(max(0.,-normal.x),4.);
       if(vColor.g>.77) glow=vec3(1.);
       gl_FragColor.rgb=mix(gl_FragColor.rgb,glow*1.22,energy);`,
    )
  }
  for (const bone of bones) {
    const pos = [],
      colors = []
    for (const child of [...bone.children]) {
      if (!child.isMesh) continue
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
  let phase = 0,
    weight = 0,
    clock = 0
  return {
    rig, energy,
    reset() {
      clock = weight = phase = energy.value = 0
    },
    animate(dt, running, v, turn, bump, time) {
      clock += dt
      weight = mix(weight, +running, 1 - Math.exp(-dt * 16))
      const power = clamp(v / 70)
      const previous = phase
      phase += dt * weight * (8 + Math.sqrt(power) * 11)
      const swing = Math.sin(phase),
        rise = Math.cos(phase),
        tired = 1 - clamp(time / 12)
      hips.position.y = 1.0 + weight * (0.024 - 0.059 * (1 - energy.value * .52) * Math.cos(phase * 2)) + 0.006 * Math.sin(clock * 3)
      hips.rotation.z = -turn * 0.29 * weight
      body.rotation.x =
        -(0.1 + 0.115 * tired + 0.39 * power + 0.08 * weight) + 0.46 * bump + 0.015 * Math.sin(3 * clock)
      body.rotation.y = weight * swing * 0.25 + (1 - weight) * 0.21
      body.rotation.z = 0.03 * rise * weight
      head.rotation.x = -body.rotation.x * 0.7 + 0.045 * rise
      for (const { s, thigh, calf, foot, arm, elbow } of limbs) {
        const f = s * swing
        thigh.rotation.x = mix(s * 0.27 + 0.104, f * (0.48 + 0.56 * power) + 0.27, weight)
        thigh.rotation.z = s * (0.092 - weight * 0.05)
        calf.rotation.x = mix(-0.21, -0.33 - (0.82 + 0.54 * power) * Math.max(0, s * rise), weight)
        foot.rotation.x = -0.43 * (calf.rotation.x + thigh.rotation.x) - weight * 0.39
        arm.rotation.z = s * (0.19 + 0.12 * weight)
        arm.rotation.x = mix(-0.26 - s * 0.29, -f * (0.69 + 0.47 * power) - 0.49, weight)
        elbow.rotation.x = mix(0.47, 0.96 + 0.33 * power, weight)
      }
      tails.forEach((row, i) =>
        row.forEach((seg, j) => {
          seg.rotation.y = (j === 0 ? -0.91 + 0.43 * weight : 0) + 0.097 * Math.sin(clock * 7 - j + i)
          seg.rotation.x =
            (j === 0 ? 0.35 + 0.5 * i - 0.43 * weight : 0) + 0.17 * Math.cos(clock * (6 + 8 * weight) - j + i)
        }),
      )
      return Math.floor(phase / Math.PI) !== Math.floor(previous / Math.PI)
    },
  }
}
