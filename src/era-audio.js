// Keep the array identities used by voice rotation and cooldowns. Only the
// decoded buffers are temporary. A source already playing retains its buffer.
export class EraAudio {
  constructor(fail) {
    this.fail = fail
    this.groups = Array.from({ length: 8 }, () => [])
    this.cursors = Array(8).fill(0)
  }
  bank(age, count, decode) {
    const clips = []
    let data
    const load = () => {
      if (!data && !this.failed) {
        try {
          data = decode()
        } catch (error) {
          this.failed = true
          this.fail(error)
        }
      }
      return data
    }
    for (let i = 0; i < count; i++) {
      Object.defineProperty(clips, i, { enumerable: true, get: () => load()?.[i] ?? null })
    }
    this.groups[age].push({ load, drop: () => { data = undefined } })
    return clips
  }
  select(age) {
    if (age === this.age) return
    this.age = age
    for (let i = 0; i < this.groups.length; i++) {
      if (i === age) continue
      for (const bank of this.groups[i]) bank.drop()
      this.cursors[i] = 0
    }
  }
  // Warm a bounded number of banks. A debug jump or a missing prediction
  // still gets the correct sample synchronously on first use.
  warm(age, count) {
    const banks = this.groups[age]
    while (count-- > 0 && this.cursors[age] < banks.length && !this.failed)
      banks[this.cursors[age]++].load()
  }
}

export const creatureAge = {
  airliner: 0, wheel: 0, freighter: 0,
  train: 1, airship: 1, bell: 2, statue: 2, dragonboat: 2, horse: 2,
  caveBear: 3, giantDeer: 3, woollyRhino: 3, saberCat: 3, mammoth: 3,
  ankylosaur: 4, mosasaur: 4, triceratops: 4, rex: 4, marine: 4, pterosaur: 4, sauropod: 4,
}
