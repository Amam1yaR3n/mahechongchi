import { biome, key, SIZE } from './rules.js'

// Adjacent streets use the same schedule, so a car crossing a seam has
// exactly one successor position. Keep the actual vehicle, including its
// paint and reaction state. Each lane has two staggered streams.
const half = SIZE / 2
const streams = [
  { radius: 7.33, speed: 4, offset: -17 },
  { radius: 7.33, speed: 4, offset: 17 },
  { radius: 2.7, speed: 6, offset: -32 },
  { radius: 2.7, speed: 6, offset: 12 },
]

export function street(tile) {
  const slots = []
  for (const o of tile.movers) {
    if (o.type !== 'car') continue
    const outer = Math.abs(o.x - tile.x) > 5
    const index = (outer ? 0 : 2) + Number((o.z - tile.z) * o.dir > 0)
    const track = streams[index]
    o.stream = index
    o.z = o.origin = tile.z + o.dir * track.offset
    slots[index * 2 + Number(o.dir > 0)] = { ...o }
  }
  tile.street = {
    north: biome(tile.i, tile.j - 1) === 'city',
    south: biome(tile.i, tile.j + 1) === 'city',
    slots,
  }
}

// Only the outside of the streamed area admits new traffic. A smashed
// or parked vehicle leaves a gap that travels down the street with the flow.
function handoff(tiles, index, sign) {
  const incoming = []
  for (const tile of tiles.values()) {
    if (!tile.street || tile.age !== 0) continue
    for (let k = tile.movers.length - 1; k >= 0; k--) {
      const o = tile.movers[k]
      if (o.stream !== index || o.hit || o.parked) continue
      const direction = o.dir * sign
      if (direction > 0 ? tile.street.south : tile.street.north) {
        const next = tiles.get(key(tile.i, tile.j + direction))
        tile.movers.splice(k, 1)
        if (next?.street) {
          o.tile = next
          incoming.push(o)
        }
      } else o.dir *= -1
    }
    for (const dir of [-1, 1]) {
      const from = -dir * sign
      if (!(from > 0 ? tile.street.south : tile.street.north)) continue
      if (tiles.get(key(tile.i, tile.j + from))?.street) continue
      const template = tile.street.slots[2 * index + Number(dir > 0)]
      if (template) incoming.push({ ...template })
    }
  }
  for (const o of incoming) o.tile.movers.push(o)
}

export class Traffic {
  cycles = []
  positions = []
  update(tiles, time) {
    for (let i = 0; i < streams.length; i++) {
      const { offset, speed } = streams[i]
      const phase = offset - speed * time
      const cycle = Math.floor((phase + half) / SIZE)
      const delta = cycle - (this.cycles[i] ?? cycle)
      // The world clock also runs backwards during a rewind.
      for (let n = 0; n < Math.abs(delta); n++) handoff(tiles, i, Math.sign(delta))
      this.cycles[i] = cycle
      this.positions[i] = phase - cycle * SIZE
    }
  }
  drive(o) {
    const { tile, dir, stream } = o
    const { radius } = streams[stream]
    const along = this.positions[stream]
    const z = dir * along
    const road = z > 0 ? tile.street.south : tile.street.north
    // Round the end of the road entirely on asphalt. The two halves of
    // the bend meet with the same position, wheel direction and velocity.
    const bend = radius * Math.PI / 2 + 2
    const angle = road ? 0 : Math.max(0, Math.abs(z) - (half - bend)) * Math.PI / (2 * bend)
    o.turn = -Math.sign(along) * angle
    o.x = tile.x + dir * radius * Math.cos(angle)
    o.z = tile.z + (angle ? Math.sign(z) * (half - bend + radius * Math.sin(angle)) : z)
    const s = Math.sin(angle), c = Math.cos(angle)
    const w = stream < 2 ? 2.06 : 1.84, d = stream < 2 ? 4.46 : 4.1
    o.w = w * c + d * s
    o.d = d * c + w * s
  }
}
