import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

/** Read-only access to the releases. Only release builds include it, and it's never in Git. */
function updateToken(): string {
  if (process.env.DURANVA_RELEASE !== '1') return ''
  const path = join(homedir(), '.duranva', 'token.txt')
  if (!existsSync(path)) throw new Error(`Release builds need the update token in ${path}`)
  return readFileSync(path, 'utf8').trim()
}

export default defineConfig({
  main: {
    define: { __UPDATE_TOKEN__: JSON.stringify(updateToken()) },
    // AI programs have the path of the bridge in their settings, so it has to stay the same in every version.
    build: { rollupOptions: { output: { chunkFileNames: '[name].js' } } }
  },
  preload: {},
  renderer: {
    resolve: { alias: { '@branding': resolve('branding') } },
    server: { fs: { allow: [resolve('.')] } },
    plugins: [react()]
  }
})
