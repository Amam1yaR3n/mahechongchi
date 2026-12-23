import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { sweep } from '../src/rules.js'

test('Two routes 10 cm apart hit the same rock across x = -48 and a wider route clears it', () => {
  const world = new World(new Scene())
  world.refresh({ x: -48.05, z: -638.94 }, 0)
  const owner = world.at(-47, -642)
  const o = owner.objects.find(o => o.type === 'rock' && Math.abs(o.x + 47.167) < 0.01)
  const check = x => {
    const tile = world.at(x, -642)
    return [...tile.objects, ...tile.fringe].filter(a => !a.hit && a === o && sweep(x, -638.94, 0, -8, a)).length
  }
  assert.equal(check(-48.05), 1)
  assert.equal(check(-47.95), 1)
  assert.equal(check(-49.95), 0)
  world.refresh({ x: -47.95, z: -638.94 }, 0)
  assert.equal(check(-48.05), 1)
  o.hit = true
  assert.equal(check(-48.05), 0)
  world.refresh({ x: -48, z: -638.94 }, 1)
  assert(!world.at(-48.05, -642).fringe.includes(o))
})

test('A large sloping rock takes more force than loose stones and rolls over actual terrain', () => {
  const w = new World(new Scene())
  w.refresh({ x: -48, z: -642 }, 0)
  const tile = w.at(-47, -642)
  const o = tile.objects.find(o => o.type === 'rock' && Math.abs(o.x + 47.167) < 0.01)
  const p = { x: o.x - 7, y: o.y, z: o.z + 15, yaw: 0, age: 0, v: 59, air: 0, game: 180 }
  const step = (moved = 1) => w.pressure.update(w, p, 1 / 60, moved, false)
  step()
  assert(!o.hit)
  p.game = 240
  step()
  const rock = w.pressure.chips.find(c => c.rolling && c.x === o.x)
  assert(rock && o.hit && rock.vx > 0)
  assert.equal(rock.w, o.parts[0][4])
  for (let i = 0; i < 8; i++) step(0)
  assert.equal(rock.floor, w.height(rock.x, rock.z))
  assert(rock.spin !== 0)
})
