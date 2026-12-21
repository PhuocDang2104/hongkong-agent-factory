import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { files, readAsset } from './files.mjs'

// Write only browser assets to a new directory. Never copy a checkout or overwrite a release.
const target = mkdtempSync(join(process.argv[2] || tmpdir(), 'atoms-landing-'))
for (const name of files.keys()) {
  const file = join(target, name)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, readAsset(name), { flag: 'wx' })
}
console.log(target)
