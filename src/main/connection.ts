import { app, ipcMain, net } from 'electron'
import { channels } from '../shared/api'

/** Where updates come from. Being on some other network isn't enough: classified ones are networks too. */
const updateService = 'https://api.github.com/'
const longestWait = 4000

/** Tests use a local server, which installed copies ignore. */
const address = () => (app.isPackaged ? updateService : process.env.DURANVA_CONNECTION_CHECK)

/** Only asks whether anything answers. Nothing about the drawing is sent. */
async function isOnline(): Promise<boolean> {
  const url = address()
  if (!url) return false
  try {
    // Any answer will do. A page that only pretends to be the service fails its certificate check.
    await net.fetch(url, { method: 'HEAD', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(longestWait) })
    return true
  } catch {
    return false
  }
}

export function registerConnectionHandlers(): void {
  ipcMain.handle(channels.isOnline, isOnline)
}
