import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { app, ipcMain, net, shell, utilityProcess, type UtilityProcess } from 'electron'
import { channels, type DemoState } from '../shared/api'
import { demoAddress, demoPort, isNearby } from '../shared/network'
import { connectTo } from './server'

/*
 * Lets testers try working together, on a server with made-up people inside the installed app. This
 * has to go before the final version. The server plan lists everything that belongs to it.
 */

/** Making all the drawings takes a while on a slow computer. */
const timeToStart = 90_000
const timeToAnswer = 5000

let state: DemoState = { status: 'off' }
let server: UtilityProcess | null = null

/** Tests stand in for a network with this computer alone, because Windows asks about anything more. */
const pretended = app.isPackaged ? undefined : process.env.DURANVA_DEMO_NETWORK

const addressesHere = () =>
  Object.values(networkInterfaces())
    .flatMap((each) => each ?? [])
    .filter(({ family, internal, address }) => family === 'IPv4' && !internal && isNearby(address))
    .map(({ address }) => address)

function launch(names: readonly string[]): Promise<string> {
  const isShared = names.length > 0
  const root = app.getAppPath()
  const child = utilityProcess.fork(join(root, 'dist/local-server/main.mjs'), [], {
    serviceName: 'Duranva demo',
    stdio: ['ignore', 'pipe', 'ignore'],
    env: {
      ...process.env,
      DURANVA_SERVER_DATA: '',
      DURANVA_SERVER_ACCEPTED: 'UNCLASSIFIED',
      DURANVA_SERVER_SAMPLES: '1',
      DURANVA_SERVER_MODELS: join(root, 'out/main/chunks'),
      DURANVA_SERVER_NAMES: names.join(','),
      DURANVA_SERVER_HOST: isShared && !pretended ? '0.0.0.0' : '127.0.0.1',
      DURANVA_SERVER_PORT: isShared && !pretended ? String(demoPort) : '0'
    }
  })
  server = child
  return new Promise((resolve, reject) => {
    const fail = () => {
      clearTimeout(timer)
      child.kill()
      reject(new Error(isShared ? "The demo couldn't start. Another one may be running on this computer." : "The demo couldn't start."))
    }
    const timer = setTimeout(fail, timeToStart)
    child.stdout!.on('data', (text) => {
      const port = /http:\/\/[\d.]+:(\d+)/.exec(String(text))?.[1]
      if (!port) return
      clearTimeout(timer)
      resolve(`http://127.0.0.1:${port}`)
    })
    child.once('exit', () => {
      fail()
      if (server !== child) return
      server = null
      state = { status: 'off' }
      void connectTo(null)
    })
  })
}

async function start(isShared: boolean): Promise<void> {
  if (server || state.status !== 'off') return
  const names = !isShared ? [] : pretended ? pretended.split(',') : addressesHere()
  if (isShared && names.length === 0) throw new Error("This computer isn't on a network that others could join from.")
  const address = await launch(names)
  const { port } = new URL(address)
  state = { status: 'running', address, invitations: names.map((name) => `http://${name}:${port}`) }
  await connectTo(address)
}

async function joinAt(text: string): Promise<void> {
  if (state.status !== 'off') return
  const address = demoAddress(text)
  if (!address) throw new Error('Type the address that the other person sees, such as 192.168.1.5:4780.')
  const answers = await net.fetch(`${address}/local/people`, { credentials: 'omit', signal: AbortSignal.timeout(timeToAnswer) }).then(({ ok }) => ok, () => false)
  if (!answers) throw new Error('No demo answers there. Check the address, that you are on the same network, and that Windows Firewall on the other computer allows Duranva.')
  state = { status: 'joined', address }
  await connectTo(address)
}

async function stop(): Promise<void> {
  const child = server
  server = null
  state = { status: 'off' }
  await connectTo(null)
  child?.kill()
}

export function registerDemoHandlers(): void {
  ipcMain.handle(channels.getDemo, () => state)
  ipcMain.handle(channels.startDemo, async (_event, isShared: unknown) => (await start(isShared === true), state))
  ipcMain.handle(channels.joinDemo, async (_event, address: unknown) => (await joinAt(String(address)), state))
  ipcMain.handle(channels.stopDemo, async () => (await stop(), state))
  ipcMain.handle(channels.openDemoWebsite, async () => {
    if (state.status !== 'off' && process.env.DURANVA_HEADLESS !== '1') await shell.openExternal(state.address)
  })
}
