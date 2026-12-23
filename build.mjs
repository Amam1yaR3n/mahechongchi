import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { readFileSync as read, writeFileSync, mkdirSync } from 'node:fs'
import { epochs } from './src/rules.js'
import { groups } from './src/destruction.js'

// Release is the default for every invocation, independent of previous previews.
const [flag, ...extra] = process.argv.slice(2)
const debug = flag !== undefined
const settings = flag === '--debug' ? '1,0,1' : flag?.slice('--debug='.length)
const [rate, age, stats] = settings?.split(',').map(Number) ?? []
if (debug && (extra.length || !/^--debug(?:=(1|12|24),\d+,[01])?$/.test(flag) || !epochs[age])) {
  throw new Error('调试参数无效，请使用 --debug 或 --debug=24,0,1')
}
const dir = debug ? 'dist-debug' : 'dist'
const js = (
  await build({
    entryPoints: ['src/game.js'],
    bundle: true,
    define: {
      __DEBUG__: String(debug),
      __DEBUG_OPTIONS__: debug ? JSON.stringify({ rate, age, stats: !!stats }) : 'null',
    },
    loader: { '.pcm': 'binary' },
    minify: true,
    format: 'iife',
    target: 'es2020',
    write: false,
  })
).outputFiles[0].text
// Keep the atlas in the hashed stylesheet so the existing offline and Toy
// packages both contain it. Sprite positions follow keys, never list order.
const atlas = JSON.parse(read('src/record-models.json', 'utf8'))
const keys = groups.flatMap(([, labels]) => Object.keys(labels))
if (atlas.flat().sort().join() !== keys.sort().join())
  throw Error('破坏统计模型有变动，请运行 node scripts/render-record-models.mjs')
const columns = atlas[0].length
const sprites = atlas.flatMap((row, y) => row.map((key, x) =>
  `[data-model="${key}"]::before{background-position:${100*x/(columns-1)}% ${100*y/(atlas.length-1)}%}`))
const webp = read('src/record-models.webp').toString('base64')
const css = read('src/style.css', 'utf8') +
  `\n[data-model]::before{background-image:url(data:image/webp;base64,${webp});background-size:${columns*100}% ${atlas.length*100}%}\n` +
  sprites.join('\n')
const code = js + '\n/*!\n' + read('node_modules/three/LICENSE', 'utf8') + '\n*/\n'
const hash = content => createHash('sha256').update(content).digest('hex').slice(0, 12)
const script = 'assets/game-' + hash(code) + '.js'
const style = 'assets/style-' + hash(css) + '.css'
const html = read('src/ui.html', 'utf8')
  .replace('assets/game.js', script)
  .replace('assets/style.css', style)
if (Buffer.byteLength(html) > 1024 * 1024) throw new Error('index.html 解压后超过 1 MB，已停止构建。')
if (!debug && [html, css, js].some(file => /modeTime|debugInfo|debugAge|切换时代|体验模式|极速体验|快速体验|普通模式/.test(file))) {
  throw new Error('发售版包含调试控件，已停止构建。')
}
mkdirSync(dir + '/assets', { recursive: true })
writeFileSync(dir + '/' + script, code)
writeFileSync(dir + '/' + style, css)
writeFileSync(dir + '/index.html', html)
if (debug && age===7 && rate===1) {
  for (const preview of ['magma','aurora','eclipse','rings','binary','binary-cold','pulsar','black-hole','space-distant','space-stars']) writeFileSync(dir + '/' + preview + '.html', html)
}
