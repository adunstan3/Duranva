// Opens Duranva twice with a local server in between, to try sharing as two people. Everything is gone afterwards.
import { spawn } from 'node:child_process'
import console from 'node:console'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'

const electron = createRequire(import.meta.url)('electron')
const folder = mkdtempSync(join(tmpdir(), 'duranva-demo-'))
const server = spawn(process.execPath, ['dist/local-server/main.mjs'], { env: { ...process.env, DURANVA_SERVER_PORT: '0', DURANVA_SERVER_DATA: '' }, stdio: ['ignore', 'pipe', 'inherit'] })
const address = await new Promise((resolve, reject) => {
  server.stdout.on('data', (text) => {
    const found = /http:\/\/[\d.:]+\d/.exec(String(text))
    if (found) resolve(found[0])
  })
  server.once('exit', () => reject(new Error("The local server didn't start.")))
})

const env = { ...process.env, DURANVA_SERVER: address }
delete env.ELECTRON_RUN_AS_NODE
const open = (name) =>
  new Promise((closed) => spawn(electron, ['.', `--user-data-dir=${join(folder, name)}`], { env, stdio: 'ignore' }).once('exit', closed))
console.log('Two windows are opening. Sign in as someone else in each. Close both to end the demo.')
await Promise.all([open('one'), open('two')])
server.kill()
rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
