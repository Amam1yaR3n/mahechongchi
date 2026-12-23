// Offline asset tool. Normal release/debug builds use the checked-in atlas.
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { groups } from '../src/destruction.js'

const chrome = process.env.CHROME_PATH || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'chromium')
const keys = groups.flatMap(([, labels]) => Object.keys(labels))
const columns = 8, rows = Math.ceil(keys.length / columns)
const dir = mkdtempSync(join(tmpdir(), 'record-models-'))
try {
  const file = join(dir, 'render.html')
  const bundle = await build({
    entryPoints: ['scripts/record-scene.js'], bundle: true, format: 'iife',
    globalName: 'gallery', write: false, minify: true,
  })
  writeFileSync(file, `<!doctype html><body><script>${bundle.outputFiles[0].text}
    try { document.body.textContent=gallery.render(${JSON.stringify(keys)},${columns}) }
    catch (e) { document.body.textContent=e.stack }
  </script></body>`)
  const result = execFileSync(chrome, ['--headless','--enable-unsafe-swiftshader',
    '--user-data-dir=' + dir, '--dump-dom', pathToFileURL(file).href],
    { encoding: 'utf8', stdio: ['ignore','pipe','pipe'], maxBuffer: 8*1024*1024, timeout: 90000 })
  const image = result.match(/<body>data:image\/webp;base64,([^<]+)/)
  if (!image) throw Error(result.slice(0, 1000))
  writeFileSync('src/record-models.webp', Buffer.from(image[1], 'base64'))
  writeFileSync('src/record-models.json', JSON.stringify(Array.from({length:rows}, (_, i) =>
    keys.slice(i*columns,(i+1)*columns)), null, 2) + '\n')
} finally {
  rmSync(dir, {recursive:true, force:true})
}
