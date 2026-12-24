import { app, ipcMain, net, type WebContents } from 'electron'
import { channels } from '../shared/api'
import { ServerClient } from '../shared/serverClient'
import { serverMethods } from '../shared/sharing'

let page: WebContents | null = null

const clientFor = (address: string | null) =>
  new ServerClient(address, (url, init) => net.fetch(url, { ...init, credentials: 'omit' }), (key, message) => {
    if (page && !page.isDestroyed()) page.send(channels.live, key, message)
  })

/** Installed copies don't know of a server yet, so sharing only shows in them during a demo. */
let client = clientFor(app.isPackaged ? null : (process.env.DURANVA_SERVER ?? null))

/** Leaves the server that was used before. Null for none. */
export async function connectTo(address: string | null): Promise<void> {
  await client.signOut()
  client = clientFor(address)
}

export function registerServerHandlers(): void {
  ipcMain.handle(channels.server, ({ sender }, method: string, ...args: unknown[]) => {
    const known = serverMethods.find((name) => name === method)
    if (!known) throw new Error('Unknown request')
    page = sender
    return (client[known] as (...args: unknown[]) => unknown).apply(client, args)
  })
}
