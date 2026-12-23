import http from 'node:http'
import fs from 'node:fs'
const port = Number(process.env.PORT || 52849)
function mime(path) {
  if (path === '/index.html') return 'text/html'
  if (/^\/assets\/game-[a-f0-9]{12}\.js$/.test(path)) return 'text/javascript'
  if (/^\/assets\/style-[a-f0-9]{12}\.css$/.test(path)) return 'text/css'
}
http
  .createServer((req, res) => {
    const path = req.url.split('?')[0]
    const file = path === '/' ? '/index.html' : path
    if (!mime(file)) return res.writeHead(404).end()
    const stream = fs.createReadStream(new URL('./dist' + file, import.meta.url))
    stream.on('error', () => res.writeHead(404).end())
    stream.on('open', () => {
      res.writeHead(200, { 'Content-Type': mime(file) + '; charset=utf-8', 'Cache-Control': 'no-store' })
      stream.pipe(res)
    })
  })
  .listen(port, process.env.HOST || '127.0.0.1', () => console.log('http://localhost:' + port))
