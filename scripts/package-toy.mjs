import { execFileSync } from 'node:child_process'
import { existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))

function pad(value) {
  return String(value).padStart(2, '0')
}

function nextNumber(releases, prefix, suffix) {
  let highest = 0
  if (existsSync(releases)) {
    for (const file of readdirSync(releases)) {
      if (!file.startsWith(prefix)) continue
      if (!file.toLowerCase().endsWith(suffix)) continue
      const number = file.slice(prefix.length, -suffix.length)
      if (/^\d+$/.test(number)) highest = Math.max(highest, Number(number))
    }
  }
  return pad(highest + 1)
}

function main(args) {
  const debug = /^--debug(?:=|$)/.test(args[0]) ? args.shift() : null
  const releases = join(root, 'releases', debug ? 'debug' : '')
  const suffix = debug ? '_debug.zip' : '.zip'
  const dist = join(root, debug ? 'dist-debug' : 'dist')
  const build = () => execFileSync(process.execPath, debug ? ['build.mjs', debug] : ['build.mjs'], { cwd: root })
  if (args.length === 1 && args[0] === '--preview') {
    build()
    console.log(join(dist, 'index.html'))
    return
  }
  const now = new Date()
  const prefix = `run_${pad(now.getMonth() + 1)}${pad(now.getDate())}_`
  if (args.length === 1 && args[0] === '--next') {
    console.log(nextNumber(releases, prefix, suffix))
    return
  }
  if (args[0] === '--') args = args.slice(1)
  const number = args[0]?.trim() || nextNumber(releases, prefix, suffix)
  if (args.length > 1 || !/^\d+$/.test(number) || !Number.isSafeInteger(+number) || +number < 1) {
    throw new Error('请输入正整数，例如 1 或 05。')
  }
  const name = prefix + pad(+number) + suffix
  const target = join(releases, name)
  const conflict = new Error(`${name} 已存在，请换一个编号。原文件已保留。`)
  if (existsSync(target)) throw conflict

  // Include only runtime assets, even if dist also holds old experiments.
  build()
  const html = readFileSync(join(dist, 'index.html'), 'utf8')
  if (Buffer.byteLength(html) > 1024 * 1024) throw new Error('index.html 解压后超过 1 MB。')
  const script = html.match(/src="\.\/(assets\/game-[a-f0-9]{12}\.js)"/)?.[1]
  const style = html.match(/href="\.\/(assets\/style-[a-f0-9]{12}\.css)"/)?.[1]
  if (!script || !style) throw new Error('入口页面缺少游戏脚本或样式。')
  const files = ['index.html', script, style]
  mkdirSync(releases, { recursive: true })
  const temp = mkdtempSync(join(releases, '.toy-'))
  try {
    const zip = join(temp, name)
    execFileSync('/usr/bin/zip', ['-qX9', '-MM', zip, ...files], { cwd: dist })
    execFileSync('/usr/bin/unzip', ['-tqq', zip])
    // Publish only a complete ZIP, without replacing a concurrent build.
    linkSync(zip, target)
  } catch (error) {
    if (error.code === 'EEXIST') throw conflict
    throw error
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
  console.log(target)
}

try {
  if (process.argv.length === 3 && process.argv[2] === '--epochs') {
    const { epochs } = await import('../src/rules.js')
    console.log(epochs.map(epoch => epoch.name).join(','))
  } else main(process.argv.slice(2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
