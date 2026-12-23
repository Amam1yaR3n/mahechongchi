import * as T from 'three'
import { makeRunner } from '../../../src/runner.js'
import { clamp } from '../../../src/rules.js'
import { ribbonPair } from '../../../src/scarf.js'

function wrap(ankles) {
  return ({ rig, limbs, part }) => {
    const strip = ribbonPair(rig, 8)
    const anchors = limbs.map(({ elbow, calf, s }) => {
      const parent = ankles ? calf : elbow
      const y = ankles ? -0.367 : -0.25
      const radius = ankles ? 0.078 : 0.071
      part(
        parent,
        0xff321c,
        [
          [y - 0.053, radius, 0.083, 0.008],
          [y + 0.053, radius + 0.003, 0.088, 0.008],
        ],
        8,
      )
      return { parent, y, s, point: new T.Vector3(), lag: 0 }
    })
    let time = 0
    return {
      reset() {
        time = 0
        for (const a of anchors) a.lag = 0
      },
      update(dt, weight, v, turn, motion, reduced) {
        const wind = motion.drive * (0.35 + 0.65 * Math.sqrt(clamp(v / 90))) * (1 - 0.58 * motion.rise)
        time += dt * (reduced ? 2 : 4 + wind * 10)
        for (let k = 0; k < 2; k++) {
          const a = anchors[k]
          const p = a.point.set(0.052 * a.s, a.y, 0.043)
          for (let joint = a.parent; joint !== rig; joint = joint.parent) {
            joint.updateMatrix()
            p.applyMatrix4(joint.matrix)
          }
          a.lag += (p.y - a.lag) * (1 - Math.exp(-dt * 14))
          for (let i = 0; i <= strip.n; i++) {
            const u = i / strip.n
            const lift = ankles ? (0.18 + 0.14 * wind) * u : (-0.23 * (1 - wind) + 0.09 * wind) * u
            const flap = ankles ? 0 : Math.sin(6 * u - time + k) * 0.04 * u
            const x =
              p.x + a.s * (ankles ? 0.19 + 0.32 * wind : 0.29 + 0.5 * wind) * u - 0.23 * turn * wind * u * u
            const y = p.y + lift + flap + clamp(a.lag - p.y, -0.25, 0.25) * wind * u
            const z = p.z + (0.17 + (ankles ? 0.73 : 1.01) * wind) * u
            const h = (ankles ? 0.069 : 0.049) * (1 - 0.96 * u * u)
            strip.point(k, i, x, y, z, h, a.s * 0.013)
          }
        }
        strip.commit()
      },
    }
  }
}
export function lineup(scene, shade) {
  const root = new T.Group()
  scene.add(root)
  const models = [makeRunner(root), makeRunner(root, wrap(false)), makeRunner(root, wrap(true))]
  const shadows = [shade.clone(), shade.clone()]
  shade.add(...shadows)
  let choice = 0
  function select(i) {
    choice = i
    models.forEach(({ rig }, j) => {
      rig.visible = i === 3 || i === j
      rig.position.x = i === 3 ? (j - 1) * 2.02 : 0
    })
    shadows.forEach((shadow, j) => {
      shadow.visible = i === 3
      shadow.position.x = (j ? 1 : -1) * 2.02
    })
    document
      .querySelectorAll('#looks button')
      .forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
  }
  document.querySelectorAll('#looks button').forEach(
    (b, j) =>
      (b.onclick = () => {
        select(j)
        b.blur()
      }),
  )
  addEventListener('keydown', (e) => {
    if (!e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[1-4]$/.test(e.code))
      select(Number(e.code.at(-1)) - 1)
  })
  select(choice)
  const energy = { value: 0 }
  return {
    rig: root,
    energy,
    reset() {
      models.forEach((r) => r.reset())
    },
    animate(...args) {
      const gap = 2.02
      const scale = choice === 3 ? Math.min(1, (innerWidth / innerHeight) * 0.95) : 1
      root.scale.setScalar(scale)
      shade.scale.setScalar(scale)
      const steps = models.map((r, i) => {
        r.rig.position.x = choice === 3 ? (i - 1) * gap : 0
        r.energy.value = energy.value
        return r.animate(...args)
      })
      shadows.forEach((s, j) => {
        const dx = (j ? 1 : -1) * gap
        s.position.set(Math.cos(root.rotation.y) * dx, 0, -Math.sin(root.rotation.y) * dx)
      })
      return steps[0]
    },
  }
}
