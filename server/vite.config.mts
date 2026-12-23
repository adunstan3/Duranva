import { resolve } from 'node:path'
import { defineConfig } from 'vite'

/** Builds the local server, together with the parts of the app that it uses. */
export default defineConfig({
  root: resolve(import.meta.dirname, '..'),
  publicDir: false,
  build: {
    ssr: 'server/local/main.ts',
    // Not in out, which the installer packs.
    outDir: 'dist/local-server',
    target: 'node22',
    rolldownOptions: { output: { entryFileNames: 'main.mjs' } }
  }
})
