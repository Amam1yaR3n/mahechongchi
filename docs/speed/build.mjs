import { build } from 'esbuild'
import { readFileSync as read, writeFileSync } from 'node:fs'
const js = (await build({
  entryPoints: ['docs/speed/study.js'], bundle: true, write: false,
  minify: true, target: 'es2020', format: 'iife',
})).outputFiles[0].text
const page = read('docs/speed/template.html','utf8')
  .replace('/*study*/', () => js.replaceAll('</script', '<\\/script'))
writeFileSync('docs/速度感对比.html', page + '\n<!--\n' + read('node_modules/three/LICENSE','utf8') + '\n-->')
