import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
const read = (name) => readFileSync(name, 'utf8')
const game = read('src/game.js')
  .replace("import { makeRunner } from './runner.js'", "import { lineup } from '../docs/hero/wind/models.js'")
  .replace('  runner = makeRunner(actors),', '')
  .replace('scene.add(shade)', 'scene.add(shade)\nconst runner = lineup(actors,shade)')
if (!game.includes('const runner = lineup(') || game.includes('makeRunner('))
  throw Error('Check runner setup in src/game.js')
const js = (
  await build({
    stdin: { contents: game, resolveDir: resolve('src') },
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    write: false,
  })
).outputFiles[0].text
const css = `
#looks {display:flex;position:fixed;left:50%;transform:translateX(-50%);bottom:calc(22px + env(safe-area-inset-bottom));background:#15182ed9;border-radius:9px;padding:4px;gap:2px}
#looks button {font-size:14px;font-weight:700;border-radius:6px;background:none;white-space:nowrap;padding:8px 15px}
#looks button[aria-pressed=true] {background:#ffda56;color:#191c31}
#hint {bottom:52px}
#hint svg {display:none}
@media(max-width:800px) {
  #looks{bottom:calc(9px + env(safe-area-inset-bottom))}
  #looks button{font-size:13px;padding:7px 11px}
  .speed,.distance{bottom:46px}
  #hint{bottom:107px}
  #keys{display:none}
}
@media(max-height:575px) {
  #hint{bottom:33px}
  #keys{display:none}
  #looks{bottom:4px}
  .speed,.distance{bottom:0}
  #looks button{font-size:12px;padding:5px 8px}
}
`
const bar =
  '<div id="looks" role="group" aria-label="白影配饰，数字键 1 至 4 切换"><button>燕尾巾</button><button>双腕带</button><button>踝翼</button><button>并排对比</button></div>'
const html = read('src/ui.html')
  .replace('马赫冲驰 · 超光速奔跑', '马赫冲驰 · 白影配饰')
  .replace('</main>', '</main>' + bar)
  .replace('/*STYLE*/', () => read('src/style.css') + css)
  .replace('/*BUNDLE*/', () => js.replaceAll('</script', '<\\/script'))
writeFileSync('docs/白影配饰对比.html', html + '\n<!--\n' + read('node_modules/three/LICENSE') + '\n-->')
