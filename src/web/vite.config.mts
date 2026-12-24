import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const project = resolve(import.meta.dirname, '../..')
const { version } = JSON.parse(readFileSync(resolve(project, 'package.json'), 'utf8')) as { version: string }

/** Builds the website, which is the app's interface with a browser instead of Windows underneath. */
export default defineConfig({
  root: import.meta.dirname,
  define: { __VERSION__: JSON.stringify(version) },
  resolve: { alias: { '@branding': resolve(project, 'branding') } },
  plugins: [react()],
  worker: { format: 'es' },
  build: {
    outDir: resolve(project, 'dist/website'),
    emptyOutDir: true,
    target: 'es2024',
    // Nothing is put inside the page itself, so that the server's rules for it can stay strict.
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 10_000
  }
})
