import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { groups } from '../src/destruction.js'

test('Toy packaging rebuilds one entry, advances per day and preserves prior releases', {
  skip: process.platform !== 'darwin',
}, t => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), '马赫冲驰 test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const script = join(root, 'scripts/package-toy.mjs')
  const out = join(root, 'releases')
  mkdirSync(join(root, 'scripts'))
  mkdirSync(join(root, 'dist/assets'), { recursive: true })
  writeFileSync(join(root, 'dist/assets/game-123456789abc.js'), 'script')
  writeFileSync(join(root, 'dist/assets/style-123456789abc.css'), 'style')
  mkdirSync(out)
  copyFileSync(new URL('../scripts/package-toy.mjs', import.meta.url), script)
  writeFileSync(join(root, 'dist/unwanted.map'), 'excluded')
  const entry = '<script src="./assets/game-123456789abc.js"></script><link href="./assets/style-123456789abc.css">'
  writeFileSync(join(root, 'build.mjs'), `import {writeFileSync} from 'node:fs'; writeFileSync('dist/index.html','${entry}')`)
  const day = new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit' }).replace('/', '')
  const file = n => join(out, `run_${day}_${n}.zip`)
  const pack = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })

  writeFileSync(join(out, day === '0101' ? 'run_1231_99.zip' : 'run_0101_99.zip'), '')
  assert.equal(pack('--next').stdout.trim(), '01')
  assert.equal(pack().stdout.trim(), file('01'))
  assert.equal(execFileSync('/usr/bin/unzip', ['-Z1', file('01')], { encoding: 'utf8' }).trim(), 'index.html\nassets/game-123456789abc.js\nassets/style-123456789abc.css')
  assert.equal(execFileSync('/usr/bin/unzip', ['-p', file('01'), 'index.html'], { encoding: 'utf8' }), entry)
  assert.equal(pack('--', '5').stdout.trim(), file('05'))
  const original = readFileSync(file('05'))
  assert.match(pack('05').stderr, /已存在/)
  assert.deepEqual(readFileSync(file('05')), original)
  for (const arg of ['0', '-1', '2.3', '../foo', '--next']) {
    assert.match(pack('--', arg).stderr, /正整数/)
  }
  assert.equal(pack().stdout.trim(), file('06'))
  writeFileSync(file('99'), '')
  assert.equal(pack('--next').stdout.trim(), '100')
  const before = readdirSync(out)
  writeFileSync(join(root, 'build.mjs'), '')
  writeFileSync(join(root, 'dist/index.html'), Buffer.alloc(1024 * 1024 + 1))
  assert.match(pack().stderr, /1 MB/)
  assert.deepEqual(readdirSync(out), before)
  writeFileSync(join(root, 'build.mjs'), 'process.exit(1)')
  assert.notEqual(pack().status, 0)
  assert.deepEqual(readdirSync(out), before)
})

test('Debug previews, debug packages and stock releases stay isolated', {
  skip: process.platform !== 'darwin',
}, t => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), '马赫冲驰 builds-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'scripts'))
  for (const folder of ['src', 'node_modules'])
    symlinkSync(new URL('../' + folder, import.meta.url), join(root, folder), 'dir')
  for (const file of ['build.mjs', 'scripts/package-toy.mjs'])
    copyFileSync(new URL('../' + file, import.meta.url), join(root, file))
  const tool = (...args) => execFileSync(process.execPath, [join(root, 'scripts/package-toy.mjs'), ...args], {
    cwd: tmpdir(), encoding: 'utf8', stdio: 'pipe',
  }).trim()
  const asset = (path, name) => execFileSync('/usr/bin/unzip', ['-p', path, name], {
    // The script embeds the PCM banks. Allow unzip to return the entire
    // script for inspection independently of the 1 MiB HTML entry limit.
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  })
  const preview = tool('--debug=12,4,1', '--preview')
  assert.equal(preview, join(root, 'dist-debug/index.html'))
  assert.equal(tool('--debug', '--next'), '01')
  const debug = tool('--debug=12,4,1')
  assert.match(debug, /releases\/debug\/run_\d{4}_01_debug\.zip$/)
  const debugHTML = asset(debug, 'assets/game-*.js')
  for (const id of ['modeTime', 'debugInfo', 'debugAge', 'debugSafeArea']) assert.ok(debugHTML.includes(id))
  assert.equal(tool('--debug', '--next'), '02')
  assert.equal(tool('--next'), '01')
  const release = tool()
  assert.match(release, /releases\/run_\d{4}_01\.zip$/)
  const releaseHTML = asset(release, 'index.html')
  const js = asset(release, 'assets/game-*.js')
  const atlas = JSON.parse(readFileSync(join(root,'src/record-models.json'), 'utf8'))
  const webp = readFileSync(join(root,'src/record-models.webp')).toString('base64')
  assert.deepEqual(atlas.flat().sort(), groups.flatMap(([,labels]) => Object.keys(labels)).sort())
  for (const zip of [debug, release]) {
    const css = asset(zip, 'assets/style-*.css')
    assert.ok(css.includes('data:image/webp;base64,' + webp))
    const positions = new Set()
    for (const key of atlas.flat()) {
      const match = css.match(new RegExp('\\[data-model="' + key + '"\\]::before\\{background-position:([^}]+)'))
      assert.ok(match, key)
      positions.add(match[1])
    }
    assert.equal(positions.size, atlas.flat().length)
  }
  assert.ok(Buffer.byteLength(releaseHTML) <= 1024 * 1024)
  assert.match(releaseHTML, /src="\.\/assets\/game-[a-f0-9]{12}\.js"/)
  assert.match(releaseHTML, /href="\.\/assets\/style-[a-f0-9]{12}\.css"/)
  assert.ok(asset(release, 'assets/style-*.css').includes('#hud'))
  assert.ok(!/modeTime|debugInfo|debugAge|debugSafeArea|id="mode"|__DEBUG__/.test(releaseHTML + js))
  assert.ok(releaseHTML.includes('id="quality"') && js.includes('toy-sdk.js'))
  assert.throws(() => tool('--debug=24,99,1'))
  assert.throws(() => tool('--debug=50,0,0'))
  assert.equal(tool('--debug', '--next'), '02')
  tool('--debug', '--preview')
  assert.ok(readFileSync(join(root, 'dist/index.html'), 'utf8') === releaseHTML)
})
