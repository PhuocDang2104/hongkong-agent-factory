import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const runtime = JSON.parse(readFileSync(join(root, 'runtime.json'), 'utf8'))
export const files = new Map([['index.html', 'text/html']])
for (const [key, type] of Object.entries(runtime)) {
  if (!/^(?:assets\/)?[a-zA-Z0-9-]+[a-zA-Z0-9.-]*\.(js|css|html|png|webp|svg|woff2|txt)$/.test(key)) {
    throw new Error('Unexpected landing asset ' + key)
  }
  files.set('landing/' + key, type)
}

// The integrated app already imports Inter in atomix.tsx. Reuse that same package
// for the static preview and export, which do not run the React entry point.
const inter = join(root, '..', 'node_modules', '@fontsource-variable', 'inter')
const fontFiles = new Map()
let fontCss = ''
if (existsSync(join(inter, 'index.css'))) {
  fontCss = readFileSync(join(inter, 'index.css'), 'utf8')
  for (const [file] of fontCss.matchAll(/files\/inter-[a-z-]+-wght-normal\.woff2/g)) {
    files.set('landing/' + file, 'font/woff2')
    fontFiles.set('landing/' + file, join(inter, file))
  }
  files.set('landing/INTER-LICENSE.txt', 'text/plain')
  fontFiles.set('landing/INTER-LICENSE.txt', join(inter, 'LICENSE'))
} else {
  console.warn('Inter is unavailable. Install frontend dependencies for the Factory font.')
}

export function readAsset(name) {
  if (!files.has(name)) throw new Error('Unknown landing asset')
  if (fontFiles.has(name)) return readFileSync(fontFiles.get(name))
  if (name === 'landing/style.css') return Buffer.from(fontCss + '\n' + readFileSync(join(root, name), 'utf8'))
  return readFileSync(join(root, name))
}
