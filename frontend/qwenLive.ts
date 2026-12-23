import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

// An opt-in loopback preview. Never expose the Ollama API itself to the browser.
type Message = { role: 'user' | 'assistant'; content: string }
export function buildChat(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error('shape')
  const { language, turns } = body as { language?: unknown; turns?: unknown }
  if (Object.keys(body).length !== 2 || (language !== 'vi' && language !== 'en') ||
      !Array.isArray(turns) || turns.length > 7 || turns.length % 2 !== 1) throw Error('turns')
  const messages: Message[] = turns.map((turn, i) => {
    const role = i % 2 ? 'assistant' : 'user'
    if (turn?.role !== role || Object.keys(turn).length !== 2 || typeof turn.content !== 'string' ||
      !turn.content.trim() || turn.content.length > 1200) throw Error('turn')
    return { role, content: turn.content.trim() }
  })
  return {
    model: 'qwen3:4b', stream: false, think: false, options: { num_predict: 160 },
    messages: [{
      role: 'system',
      content: 'You are a spoken helper for the ATOMS demo. Reply in ' +
        (language === 'vi' ? 'Vietnamese' : 'English') +
        ' using at most three brief plain-text sentences. Use synthetic examples only. ' +
        'You cannot access records or take actions. Never claim to send, approve, pay or create anything. ' +
        'Mirror reviews a sample shift. The user can review the scope and open an unsent draft in Query.',
    }, ...messages],
  }
}

let occupied = false
async function talk(req: IncomingMessage, res: ServerResponse) {
  function finish(status: number, reply?: string) {
    if (res.destroyed || res.writableEnded) return
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(reply ? { reply } : {}))
  }
  const host = req.headers.host ?? ''
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ||
      !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host) ||
      req.headers.origin !== 'http://' + host || req.headers['sec-fetch-site'] !== 'same-origin' ||
      req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return finish(403)
  if (occupied) return finish(429)
  const chunks: Buffer[] = []
  let size = 0
  let payload
  try {
    for await (const chunk of req) {
      size += chunk.length
      if (size > 40000) return finish(413)
      chunks.push(chunk)
    }
    payload = buildChat(JSON.parse(Buffer.concat(chunks).toString('utf8')))
  } catch { return finish(400) }
  if (occupied) return finish(429)
  if (res.destroyed) return
  occupied = true
  const stop = new AbortController()
  res.on('close', () => stop.abort())
  try {
    const response = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.any([stop.signal, AbortSignal.timeout(45000)]), body: JSON.stringify(payload),
    })
    if (!response.ok) return finish(503)
    const content = (await response.json())?.message?.content
    if (typeof content !== 'string' || !content.trim()) return finish(502)
    finish(200, content.trim().slice(0, 1200))
  } catch { finish(503) }
  finally { occupied = false }
}

export function qwenLive(): Plugin {
  const handle = (req: IncomingMessage, res: ServerResponse) => { void talk(req, res) }
  return {
    name: 'atoms-qwen-live',
    configureServer(server) { server.middlewares.use('/api/atoms/live', handle) },
    configurePreviewServer(server) { server.middlewares.use('/api/atoms/live', handle) },
  }
}
