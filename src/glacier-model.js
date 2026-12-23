import { BufferGeometry, Float32BufferAttribute, Plane, Vector3 } from 'three'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'

// One section of the glacier, facing +Z. The névé rises behind an open
// transverse crevasse. Two offset blocks below it step down to a low tongue.
// The anchors overlap below the ice line, but their roofs are separated.
const ridge = [
  [-0.65, -0.42, -0.36],
  [-0.31, -0.42, -0.59],
  [0.15, -0.42, -0.41],
  [0.27, -0.42, 0.12],
  [-0.58, -0.42, 0.23],
  [-0.62, 0.63, -0.4],
  [0.17, 0.38, -0.26],
  [-0.57, 0.86, -0.12],
  [-0.16, 0.72, 0.04],
  [-0.54, 0.955, -0.33],
  [-0.19, 1, -0.46],
  [0.015, 0.98, -0.33],
  [0.03, 0.86, -0.105],
  [-0.36, 0.95, -0.025],
]
const shoulder = [
  [-0.18, -0.42, -0.41],
  [0.44, -0.42, -0.58],
  [0.62, -0.42, -0.17],
  [0.41, -0.42, 0.17],
  [-0.06, -0.42, 0.15],
  [0.49, 0.49, -0.45],
  [0.59, 0.37, -0.04],
  [0.45, 0.63, 0.07],
  [0.18, 0.77, -0.4],
  [0.46, 0.855, -0.33],
  [0.56, 0.83, -0.21],
  [0.35, 0.755, -0.03],
  [0.095, 0.68, -0.09],
]
const wall = [
  [-0.24, -0.4, 0.04],
  [0.38, -0.4, -0.22],
  [0.67, -0.4, 0.06],
  [0.53, -0.4, 0.42],
  [0.05, -0.4, 0.5],
  [-0.28, -0.4, 0.28],
  [-0.14, 0.34, 0.05],
  [0.55, 0.38, 0.015],
  [0.51, 0.43, 0.33],
  [0.02, 0.39, 0.38],
  [-0.18, 0.78, 0.21],
  [0.03, 0.82, 0.103],
  [0.39, 0.715, 0.07],
  [0.445, 0.675, 0.18],
  [0.27, 0.67, 0.28],
  [-0.115, 0.754, 0.315],
]
const spur = [
  [-0.62, -0.4, 0.09],
  [-0.29, -0.4, 0.03],
  [0.06, -0.4, 0.28],
  [-0.02, -0.4, 0.52],
  [-0.47, -0.4, 0.51],
  [-0.56, 0.21, 0.41],
  [-0.2, 0.31, 0.39],
  [-0.64, 0.48, 0.19],
  [-0.35, 0.62, 0.105],
  [-0.24, 0.59, 0.29],
  [-0.46, 0.495, 0.36],
]
const tongue = [
  [-0.4, -0.35, 0.34],
  [0.43, -0.35, 0.28],
  [0.62, -0.35, 0.55],
  [0.31, -0.35, 0.69],
  [-0.36, -0.35, 0.61],
  [-0.31, 0.16, 0.42],
  [0.09, 0.32, 0.33],
  [0.48, 0.17, 0.38],
  [0.36, 0.045, 0.535],
  [0.16, 0.075, 0.52],
  [-0.16, 0.155, 0.5],
]
const floe = [
  [-0.67, -0.26, 0.42],
  [-0.39, -0.26, 0.44],
  [-0.31, -0.26, 0.7],
  [-0.55, -0.26, 0.57],
  [-0.56, 0.118, 0.46],
  [-0.4, 0.095, 0.5],
  [-0.41, 0.025, 0.62],
  [-0.545, 0.04, 0.561],
]
const heel = [
  [-0.53, -0.36, -0.39],
  [0.26, -0.36, -0.32],
  [0.48, -0.36, -0.62],
  [-0.26, -0.36, -0.65],
  [-0.53, 0.11, -0.51],
  [0.11, 0.56, -0.46],
  [0.25, 0.45, -0.565],
  [-0.09, 0.15, -0.645],
]
// The final points in each profile trace the rim of the snow cap.
const depth = new Map()
function plateOf(vertices, rimCount) {
  const plate = vertices.map(v => new Vector3(...v))
  const top = Math.max(...plate.map(v => v.y))
  const lip = plate.length - rimCount
  for (const [j, v] of plate.entries()) depth.set(v, j < lip ? top - v.y : 0)
  return plate
}
const plates = [
  plateOf(ridge, 5),
  plateOf(wall, 6),
  plateOf(spur, 4),
  plateOf(tongue, 6),
  plateOf(floe, 4),
  plateOf(heel, 4),
  plateOf(shoulder, 5),
]
export const crown = plates[0].filter(v => depth.get(v) === 0)

// A single definition supplies the two section planes to both the mesh
// cutter and the crack shader. Coordinates are relative to the ice line.
export const cuts = [new Plane(new Vector3(-0.11, 1, -0.04), -0.19), new Plane(new Vector3(0.1, 1, 0.15), -0.58)]
export const iceCuts = cuts.map(({ normal: n, constant: d }) => `dot(icePoint,vec3(${n.x},1.,${n.z})) + (${d})`)

function hull(points) {
  if (points.length < 4) return []
  return new ConvexHull().setFromPoints(points).faces.map(f => {
    const e = f.edge
    return [e.tail().point, e.head().point, e.next.head().point]
  })
}

// Intersect only real edges, leaving each cut as one closed polygon on
// either side. This runs once at module load, never when spawning ice.
function divide(triangles, plane) {
  const lower = new Set(),
    upper = new Set(),
    section = []
  for (const face of triangles)
    for (let i = 0; i < 3; i++) {
      const a = face[i],
        b = face[(i + 1) % 3]
      const u = plane.distanceToPoint(a),
        v = plane.distanceToPoint(b)
      if (u <= 0) lower.add(a)
      if (u >= 0) upper.add(a)
      if (u >= 0 || v <= 0) continue
      const t = u / (u - v),
        p = a.clone().lerp(b, t)
      depth.set(p, depth.get(a) + (depth.get(b) - depth.get(a)) * t)
      lower.add(p)
      upper.add(p)
      section.push(p)
    }
  return [hull([...lower]), hull([...upper]), section]
}

const pieces = [[], [], []]
export const sections = [[], []]
export const solids = plates.map(hull)
for (const solid of solids) {
  const [base, rest, foot] = divide(solid, cuts[0])
  const [core, cap, shoulder] = divide(rest, cuts[1])
  pieces[0].push(...base)
  pieces[1].push(...core)
  pieces[2].push(...cap)
  sections[0].push(...foot)
  sections[1].push(...shoulder)
}
export const corners = pieces.map(triangles => [...new Set(triangles.flat())])

function geometry(triangles) {
  const g = new BufferGeometry()
  const positions = [],
    surface = []
  const normal = new Vector3()
  for (const [a, b, c] of triangles) {
    normal.subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize()
    const split = cuts.some(p => [a, b, c].every(v => Math.abs(p.distanceToPoint(v)) < 1e-6))
    // Keep snow on broad upward planes and deep blue on newly exposed cuts.
    const snow = split ? -1 : normal.y > 0.54 ? 1 : 0
    for (const v of [a, b, c]) {
      positions.push(v.x, v.y, v.z)
      surface.push(snow, depth.get(v))
    }
  }
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('iceFace', new Float32BufferAttribute(surface, 2))
  g.computeVertexNormals()
  return g
}
export const iceGeometry = {
  iceberg: geometry(solids.flat()),
  iceBase: geometry(pieces[0]),
  iceCore: geometry(pieces[1]),
  iceCap: geometry(pieces[2]),
}
