import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const runtime = JSON.parse(readFileSync(join(root, 'runtime.json'), 'utf8'))
export const files = new Map([['index.html', 'text/html']])
for (const [key, type] of Object.entries(runtime)) {
  if (!/^(?:assets\/)?[a-zA-Z0-9-]+[a-zA-Z0-9.-]*\.(js|css|png|svg|woff2|txt)$/.test(key)) {
    throw new Error('Unexpected landing asset ' + key)
  }
  files.set('landing/' + key, type)
}

export function readAsset(name) {
  if (!files.has(name)) throw new Error('Unknown landing asset')
  return readFileSync(join(root, name))
}
