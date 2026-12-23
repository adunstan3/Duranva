import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: { alias: { '@branding': resolve('branding') } },
    server: { fs: { allow: [resolve('.')] } },
    plugins: [react()]
  }
})
