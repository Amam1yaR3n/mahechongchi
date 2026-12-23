// Groups are also the rigid bodies used after separation. All detail is
// anchored in world coordinates, like the original landmark catalogue.
export function steamerModel(x, z) {
  const halves = [],
    funnel = [],
    smoke = []
  const navy = 0x26374c,
    ivory = 0xffe6ba,
    brass = 0xf4b553,
    glass = 0x345875
  for (const sign of [-1, 1]) {
    const group = [],
      yaw = sign < 0 ? Math.PI : 0
    const box = (u, y, v, w, h, d, c) => group.push(['box', x + u, y, z + v * sign, w, h, d, c])
    const hull = (y, s, h, c) => group.push(['shipHull', x, y, z, s, h, s, c, yaw])
    hull(-0.25, 0.96, 1.53, 0xb5402a)
    hull(1.24, 1, 1.61, navy)
    hull(2.16, 1.045, 0.32, brass)
    box(0, 3.65, 2.85, 4.76, 2.7, 5.7, ivory)
    box(0, 5.2, 2.97, 5.35, 0.42, 5.94, navy)
    box(0, 5.47, 2.94, 5.13, 0.15, 5.88, brass)
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        box(side * 2.39, 4.08, 0.7 + 1.39 * k, 0.09, 1.1, 0.95, glass)
        group.push([
          'flue',
          x + side * 2.87,
          1.38,
          z + sign * (0.68 + k * 1.24),
          0.46,
          0.24,
          0.46,
          brass,
          0,
          0,
          Math.PI / 2,
        ])
      }
      box(side * 2.89, 2.99, 2.65, 0.085, 0.085, 5.3, ivory)
      for (const at of [0.26, 2.7, 5.17]) box(side * 2.89, 2.66, at, 0.08, 0.68, 0.08, ivory)
    }
    for (let i = -1; i <= 1; i++) box(i * 1.42, 4.08, 5.71, 1.08, 1.1, 0.08, glass)
    box(0, 2.53, 7.2, 1.68, 0.5, 1.25, navy)
    if (sign < 0) {
      box(0, 6.35, 3.88, 3.85, 1.72, 2.5, ivory)
      box(0, 6.6, 3.88, 3.96, 0.84, 2.6, glass)
      box(0, 7.29, 3.88, 4.29, 0.25, 2.92, navy)
    }
    halves.push(group)
  }
  for (let i = 0; i < 2; i++) {
    const y = 7.6 + i * 4.15
    const group = [
      ['stack', x, y, z, 2.72, 4.15, 2.72, 0xcd4731],
      ['flue', x, y - 1.9, z, 3.28, 0.28, 3.28, navy],
    ]
    if (i)
      group.push(['flue', x, 13.84, z, 3.28, 0.82, 3.28, navy], ['flue', x, 14.26, z, 2.66, 0.06, 2.66, 0x151b2b])
    else group.push(['flue', x, 5.94, z, 3.4, 0.76, 3.4, navy])
    funnel.push(group)
  }
  for (let k = 0; k < 5; k++) {
    const w = 2.7 + k * 1.19
    smoke.push(['smoke', x + 0.56 * k * k, 15.85 + k * 2.64, z, w, w, w, 0x72646a, k])
  }
  return { halves, funnel, smoke, parts: [...halves.flat(), ...funnel.flat(), ...smoke] }
}
