import { spawn } from 'node:child_process'
import { open } from 'node:fs/promises'
import { basename } from 'node:path'
import { app, dialog, ipcMain, type BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import { channels, type UpdateState } from '../shared/api'
import { compareVersions, installerVersion } from '../shared/installer'
import { explain } from './files'

/** Added when the app is built. It can only read the Duranva repository. */
declare const __UPDATE_TOKEN__: string

const releases = { provider: 'github', owner: 'adunstan3', repo: 'Duranva', private: true } as const

let state: UpdateState = { status: 'idle' }
/** Starts the installer. Set once the user has agreed, and run after their work is saved. */
let install: (() => void) | null = null

/** Points the updater at the releases. Tests use a local server, which installed copies ignore. */
function connect(): boolean {
  if (app.isPackaged) {
    if (!__UPDATE_TOKEN__) return false
    autoUpdater.setFeedURL({ ...releases, token: __UPDATE_TOKEN__ })
    return true
  }
  const config = process.env.DURANVA_UPDATE_CONFIG
  if (!config) return false
  autoUpdater.updateConfigPath = config
  autoUpdater.forceDevUpdateConfig = true
  return true
}

const isInstaller = async (path: string): Promise<boolean> => {
  const file = await open(path, 'r')
  try {
    const { buffer } = await file.read(Buffer.alloc(2), 0, 2, 0)
    return buffer.toString('latin1') === 'MZ'
  } finally {
    await file.close()
  }
}

export function registerUpdateHandlers(getWindow: () => BrowserWindow): void {
  const set = (next: UpdateState) => {
    state = next
    if (!getWindow().isDestroyed()) getWindow().webContents.send(channels.updateChanged, state)
  }
  const isConnected = connect()
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.logger = null
  // Problems are also thrown to whoever asked, so this only stops them from ending the app.
  autoUpdater.on('error', () => {})
  autoUpdater.on('download-progress', ({ percent }) => {
    if (state.status === 'downloading') set({ ...state, percent: Math.round(percent) })
  })

  const closeAndInstall = (start: () => void) => {
    install = start
    getWindow().close()
  }

  ipcMain.handle(channels.getUpdateState, () => state)

  ipcMain.handle(channels.checkForUpdates, async (_event, quietly: boolean) => {
    if (state.status === 'checking' || state.status === 'downloading') return
    if (!isConnected) {
      if (!quietly) set({ status: 'failed', message: "This copy of Duranva can't check for updates online." })
      return
    }
    set({ status: 'checking' })
    try {
      const result = await autoUpdater.checkForUpdates()
      const version = result?.isUpdateAvailable ? result.updateInfo.version : null
      set(version ? { status: 'available', version } : { status: 'current' })
    } catch {
      // Being offline is normal, so it's only mentioned to someone who asked.
      set(
        quietly
          ? { status: 'idle' }
          : { status: 'failed', message: "Duranva couldn't check for updates. Check your connection, or install from a file." }
      )
    }
  })

  ipcMain.handle(channels.installUpdate, async () => {
    if (state.status !== 'available') return
    const { version } = state
    set({ status: 'downloading', version, percent: 0 })
    try {
      await autoUpdater.downloadUpdate()
      set({ status: 'available', version })
      closeAndInstall(() => autoUpdater.quitAndInstall(true, true))
    } catch {
      set({ status: 'failed', message: "The update couldn't be downloaded. Nothing has changed." })
    }
  })

  ipcMain.handle(channels.installUpdateFile, async () => {
    const window = getWindow()
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: 'Choose a Duranva installer',
      filters: [{ name: 'Duranva installer', extensions: ['exe'] }],
      properties: ['openFile']
    })
    const path = filePaths[0]
    if (canceled || !path) return
    try {
      const version = installerVersion(basename(path))
      if (!version || !(await isInstaller(path))) {
        set({ status: 'failed', message: 'Choose a file named like “Duranva-Setup-1.2.3.exe”.' })
        return
      }
      const difference = compareVersions(version, app.getVersion())
      const action = difference > 0 ? 'Update to' : difference < 0 ? 'Go back to' : 'Reinstall'
      const { response } = await dialog.showMessageBox(window, {
        type: 'question',
        message: `${action} version ${version}?`,
        detail:
          'Your work is saved first, then Duranva closes, installs and opens again. ' +
          'Only continue if the file came from someone you trust.',
        buttons: [`${action} ${version}`, 'Cancel'],
        defaultId: 1,
        cancelId: 1
      })
      if (response !== 0) return
      closeAndInstall(() => {
        spawn(path, ['--updated', '/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref()
      })
    } catch (error) {
      set({ status: 'failed', message: explain(error) })
    }
  })
}

/** Called when the user stays in the app after all. */
export function cancelInstall(): void {
  install = null
}

/** Called once the window has closed, when everything is saved. */
export function runInstall(): void {
  install?.()
  install = null
}
