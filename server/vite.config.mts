import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

/** What PostgreSQL loads from beside its own code. */
const databaseFiles = ['pglite.wasm', 'pglite.data', 'initdb.wasm']

/** Builds the local server, together with the parts of the app that it uses. */
export default defineConfig({
  root: resolve(import.meta.dirname, '..'),
  publicDir: false,
  // Everything it needs is in one folder, so that the installed app can start it too.
  ssr: { noExternal: true },
  plugins: [
    {
      name: 'database-files',
      generateBundle() {
        const folder = dirname(fileURLToPath(import.meta.resolve('@electric-sql/pglite')))
        for (const fileName of databaseFiles) this.emitFile({ type: 'asset', fileName, source: readFileSync(resolve(folder, fileName)) })
      }
    }
  ],
  build: {
    ssr: 'server/local/main.ts',
    // Not in out, which the installer packs.
    outDir: 'dist/local-server',
    target: 'node22',
    // PostgreSQL uses eval, which it warns about.
    rolldownOptions: { checks: { eval: false }, output: { entryFileNames: 'main.mjs', codeSplitting: false } }
  }
})
