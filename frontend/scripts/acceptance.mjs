// Bundle the same pure DAG evaluator shipped with Studio. No browser, storage or connectors.
import { build } from 'vite'
await build({
  configFile: false, envFile: false, publicDir: false,
  build: { ssr: 'scripts/run-examples.mjs', outDir: 'checks',
    rollupOptions: { output: { entryFileNames: 'evaluate.mjs', inlineDynamicImports: true } } },
})
