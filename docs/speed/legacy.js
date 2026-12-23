import * as T from 'three'
import { clamp } from '../../src/rules.js'
import { Effects as Base } from '../../src/effects.js'

// Camera lines and 12-frame ribbons for the original A/B control.
export class Effects extends Base {
  constructor(scene, camera) {
    super(scene)
    this.pop = 0
    this.trails = [-1, 1].map((side) => {
      const geo = new T.BufferGeometry(),
        ix = []
      geo.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * 2 * 12), 3))
      for (let i = 0; i < 22; i += 2) ix.push(i, i + 1, i + 2, i + 1, i + 2, i + 3)
      geo.setIndex(ix)
      const mesh = new T.Mesh(
        geo,
        new T.MeshBasicMaterial({
          color: 0xffb141,
          transparent: true,
          opacity: 0.7,
          depthWrite: false,
          side: T.DoubleSide,
          blending: T.AdditiveBlending,
        }),
      )
      mesh.frustumCulled = false
      mesh.visible = false
      scene.add(mesh)
      return { side, mesh, points: Array.from({ length: 12 }, () => new T.Vector3()) }
    })
    this.wasRunning = false
    const g = new T.BufferGeometry()
    this.rays = new Float32Array(180 * 6)
    g.setAttribute('position', new T.BufferAttribute(this.rays, 3))
    this.bursts = Array.from({ length: 180 }, () => [
      Math.random() * Math.PI * 2,
      0.2 + Math.random() * 0.85,
      Math.random(),
    ])
    this.lines = new T.LineSegments(
      g,
      new T.LineBasicMaterial({ transparent: true, opacity: 0, color: 0xffe4b5, depthWrite: false }),
    )
    this.lines.frustumCulled = false
    camera.add(this.lines)
  }
  clear() {
    super.clear()
    this.pop = 0
    this.wasRunning = false
  }
  update(p, dt, rate, kind) {
    super.update(p, dt, rate, kind)
    const space = p.age === 7, moving = p.running && !p.blocked
    const power = clamp(p.v / 100), dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw)
    for (const { mesh, points, side } of this.trails) {
      const pos = mesh.geometry.attributes.position
      mesh.visible = !space && !p.wall && moving && p.v > 28
      if (!mesh.visible) continue
      mesh.material.color.setHex(p.age >= 1 || p.game >= 720 ? 0x7befff : 0xffb63a)
      const x = p.x - dz * 0.32 * side,
        z = p.z + dx * 0.32 * side,
        y = p.y + 1.3 + side * Math.sin(p.elapsed * 17) * 0.12
      if (!this.wasRunning) points.forEach((pt) => pt.set(x, y, z))
      const pt = points.pop()
      points.unshift(pt.set(x, y, z))
      for (let i = 0; i < points.length; i++) {
        const u = points[i],
          reach = Math.hypot(x - u.x, z - u.z)
        const width = clamp(1 - reach / 4.1) * 0.045 * power
        pos.setXYZ(i * 2, u.x, u.y - width, u.z)
        pos.setXYZ(i * 2 + 1, u.x, u.y + width, u.z)
      }
      pos.needsUpdate = true
    }
    this.wasRunning = this.trails[0].mesh.visible
    this.pop = Math.max(0, this.pop - dt * 1.7)
    const fx = space ? 0.4 : power
    this.lines.material.opacity = moving ? fx * 0.52 + this.pop * 0.49 : 0
    this.lines.visible = this.lines.material.opacity > 0.035
    if (!this.lines.visible) return
    const pts = this.lines.geometry.attributes.position
    this.lines.material.color.setHex(space ? 0x94c8ff : 0xffe4b5)
    this.bursts.forEach((a, j) => {
      a[2] = (a[2] + dt * (0.67 + fx) * a[1]) % 1
      const u = (space ? 0.06 : 0.32) + a[2] * 0.94
      const x = Math.cos(a[0]),
        y = Math.sin(a[0])
      const k = u + u * (0.016 + fx * 0.23) * a[1]
      pts.setXYZ(j * 2, x * u, y * u, -1)
      pts.setXYZ(j * 2 + 1, x * k, y * k, -1)
    })
    pts.needsUpdate = true
  }
}
