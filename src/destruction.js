// Stable save keys. Labels and display order can change independently.
export const groups = [
  ['建筑与设施', {
    tower: '现代高楼', factory: '砖砌厂房', timber: '木构民居', pagoda: '佛塔',
    lamp: '路灯', signal: '交通信号灯', turbine: '风力发电机', wheel: '摩天轮', bell: '巨型铜钟', statue: '文官石像', iceCamp: '原始人营地', waterTower: '水塔', boiler: '锅炉', barrel: '木桶', coalPile: '路边煤堆', stall: '摊位', paifang: '牌坊', stoneLantern: '石灯笼', granary: '粮仓',
  }],
  ['交通工具', {
    sedan: '轿车', taxi: '出租车', coach: '马车', oxCart: '牛车', motorcar: '早期汽车', coalWagon: '煤车', train: '蒸汽火车', airliner: '双发喷气客机', airship: '齐柏林飞艇',
    motorboat: '机动艇', skiff: '单桅帆船', steamer: '蒸汽船', sailboat: '红帆船', dragonboat: '龙舟', freighter: '集装箱货轮',
  }],
  ['人物与动物', {
    person: '行人', horse: '马匹', elephant: '非洲象', mammoth: '长毛猛犸象', saberCat: '剑齿虎', woollyRhino: '披毛犀', giantDeer: '巨角鹿', caveBear: '洞熊', whale: '蓝鲸', octopus: '巨型章鱼',
    sauropod: '腕龙', rex: '霸王龙', triceratops: '三角龙', ankylosaur: '甲龙',
    pterosaur: '无齿翼龙', beast: '蛇颈龙', mosasaur: '沧龙',
  }],
  ['植被', {
    maple: '枫树', fir: '冷杉', banyan: '千年巨榕', cactus: '巨人柱仙人掌', araucaria: '南洋杉',
    fern: '树蕨', fiddlehead: '卷叶幼蕨', cycad: '苏铁', bennettite: '本内苏铁', raft: '大薸（水浮莲）',
  }],
  ['自然地貌', {
    granite: '花岗岩块', sandstone: '砂岩块', iceRock: '冰岩块', lavaRock: '熔岩块', mesa: '砂岩台地', iceberg: '冰山', icicle: '冰柱', floe: '浮冰',
    vent: '火山', lavaBomb: '火山弹', sulfur: '硫磺结晶', smoker: '海底喷口', lavaArch: '火山岩拱',
    lavaDome: '熔岩穹丘', pumice: '浮岩群', basalt: '玄武岩柱', iron: '巨型陨铁', fountain: '熔岩喷泉', lavaPlate: '结壳岩板', magmaBubble: '岩浆气泡', crystalCluster: '晶体簇', craterRim: '陨击坑边缘岩壁', meteor: '陨石',
  }],
  ['宇宙天体', { rockPlanet: '岩石行星', magmaPlanet: '熔岩行星', icePlanet: '极光冰星', eclipsePlanet: '日食星球', ringPlanet: '带环行星', binaryStars: '冷暖双星', pulsar: '脉冲星', blackHole: '黑洞' }],
  ['旧版未分类记录', { tree: '树木', rock: '岩石', car: '汽车', boat: '小船' }],
]
const kinds = new Set(groups.flatMap(([, labels]) => Object.keys(labels)))

export function destructionKind(o) {
  switch (o.type) {
    case 'tower':
      if (o.tile.age === 1) return 'factory'
      if (o.tile.age === 2) return o.landmark ? 'pagoda' : 'timber'
      return 'tower'
    case 'pole': return o.signal ? 'signal' : 'lamp'
    case 'animal': return o.tile.age === 3 ? 'mammoth' : 'sauropod'
    case 'tree': return o.variety ?? o.species ?? 'tree'
    case 'car': return o.motor ? 'motorcar' : o.taxi === undefined ? 'car' : o.taxi ? 'taxi' : 'sedan'
    case 'boat': return !o.tile ? 'boat' : o.tile.age === 0 ? 'motorboat' : 'skiff'
    case 'rock':
      if (!o.tile) return 'rock'
      if (o.tile.age >= 5) return 'lavaRock'
      if (o.tile.age === 3) return 'iceRock'
      return o.tile.kind === 'desert' ? 'sandstone' : 'granite'
    default: return o.type
  }
}

// A recovering animal or giant may be hit repeatedly. Keep only weak
// references so leaving a tile can release all its objects.
function createRecorder(add) {
  const seen = new WeakSet()
  return object => {
    if (seen.has(object)) return
    const kind = destructionKind(object)
    if (!kinds.has(kind)) return
    seen.add(object)
    add(kind)
  }
}

const aliases = new Map([['mill', 'factory'], ['lowCycad', 'cycad']])
export function readCounts(value) {
  const counts = {}
  // Merge former variants. Obsolete part keys never enter a total or a new save.
  for (const [key, n] of Object.entries(value ?? {})) {
    const kind = aliases.get(key) ?? key
    if (kinds.has(kind) && Number.isSafeInteger(n) && n > 0)
      counts[kind] = Math.min(Number.MAX_SAFE_INTEGER, (counts[kind] || 0) + n)
  }
  return counts
}

export function sumCounts(...records) {
  const result = {}
  for (const counts of records) {
    for (const [key, n] of Object.entries(counts))
      result[key] = Math.min(Number.MAX_SAFE_INTEGER, (result[key] || 0) + n)
  }
  return result
}

// Accumulate a frame's events before touching browser storage. The same
// recorder survives checkpoints so a second impact cannot count again.
export function createTally(onDirty) {
  let pending
  const record = createRecorder(key => {
    const first = !pending
    pending ??= {}
    pending[key] = (pending[key] || 0) + 1
    if (first) onDirty()
  })
  return {
    record,
    get dirty() { return !!pending },
    counts: () => pending ?? {},
    take() {
      const delta = pending ?? {}
      pending = undefined
      return delta
    },
  }
}
