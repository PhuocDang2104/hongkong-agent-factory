import { createServer } from 'node:http'
import { files, readAsset } from './files.mjs'

const port = Number(process.argv[2] ?? 4173)
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  const name = url.pathname.slice(1) || 'index.html'
  if (url.searchParams.has('view') || url.searchParams.has('tool') || url.pathname === '/login') {
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('This route is available in the integrated ATOMS build.')
    return
  }
  if (!files.has(name) || !['HEAD', 'GET'].includes(req.method)) {
    res.writeHead(404).end()
    return
  }
  try {
    const bytes = readAsset(name)
    res.writeHead(200, {
      'Content-Type': files.get(name),
      'Content-Length': bytes.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; font-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'",
    })
    res.end(req.method === 'HEAD' ? undefined : bytes)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/'))
