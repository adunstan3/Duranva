import { app, ipcMain, net, type WebContents } from 'electron'
import { channels } from '../shared/api'
import { ServerClient } from '../shared/serverClient'
import { serverMethods } from '../shared/sharing'

/** Installed copies don't know of a server yet, so nothing about sharing shows in them. */
const address = app.isPackaged ? null : (process.env.DURANVA_SERVER ?? null)

export function registerServerHandlers(): void {
  let page: WebContents | null = null
  const client = new ServerClient(address, (url, init) => net.fetch(url, { ...init, credentials: 'omit' }), (key, message) => {
    if (page && !page.isDestroyed()) page.send(channels.live, key, message)
  })
  ipcMain.handle(channels.server, ({ sender }, method: string, ...args: unknown[]) => {
    const known = serverMethods.find((name) => name === method)
    if (!known) throw new Error('Unknown request')
    page = sender
    return (client[known] as (...args: unknown[]) => unknown).apply(client, args)
  })
}
