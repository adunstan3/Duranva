import { join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron'
import icon from '../../branding/duranva-app-icon.ico?asset'
import { channels } from '../shared/api'
import { registerAgentHandlers } from './agents'
import { registerConnectionHandlers } from './connection'
import { registerDemoHandlers } from './demo'
import { registerExportHandlers } from './export'
import { allowFile, registerFileHandlers } from './files'
import { registerLibraryHandlers } from './library'
import { describeSystem, log, logWindow, readLog, startLog } from './log'
import { registerRecordingHandlers } from './recordings'
import { registerServerHandlers } from './server'
import { registerSubjectHandlers } from './subject'
import { cancelInstall, registerUpdateHandlers, runInstall } from './updates'

// End-to-end tests set this so that no window ever appears on the developer's screen.
const headless = process.env.DURANVA_HEADLESS === '1'
const savingTimeout = 10_000

let window: BrowserWindow
let requestedFile: string | null = null
/** The app's own top bar is the title bar. Windows only draws the buttons at its right end. */
let titleBar = { color: '#052136', symbolColor: '#FFFFFF', height: 32 }

function createWindow(): void {
  window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 600,
    show: false,
    icon,
    title: 'Duranva',
    backgroundColor: '#EAEAEE',
    titleBarStyle: 'hidden',
    titleBarOverlay: titleBar,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Chromium's own checker downloads its dictionaries. Duranva brings one along instead.
      spellcheck: false,
      // Windows slows hidden windows to about one frame a second. Rendering off-screen avoids that.
      offscreen: headless,
      backgroundThrottling: !headless
    }
  })

  if (!headless) window.once('ready-to-show', () => window.show())
  logWindow(window)
  saveBeforeClosing(window)
  recoverFromCrash(window)
  window.on('closed', runInstall)

  // The app is offline and single-page: never open windows or leave the page.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (!app.isPackaged && devUrl) void window.loadURL(devUrl)
  else void window.loadFile(join(__dirname, '../renderer/index.html'))
}

/** Loads the page again when it's gone altogether, for example because it ran out of memory. */
function recoverFromCrash(window: BrowserWindow): void {
  let recent: number[] = []
  window.webContents.on('render-process-gone', (_event, { reason }) => {
    if (reason === 'clean-exit' || window.isDestroyed()) return
    recent = [...recent.filter((time) => Date.now() - time < 60_000), Date.now()]
    // A page that keeps failing is left alone, so that the window can still be closed.
    if (recent.length <= 3) window.webContents.reload()
    else log('gave up', 'The page failed too often.')
  })
}

/** Lets the page save its last changes before the window goes away. */
function saveBeforeClosing(window: BrowserWindow): void {
  let closing = false
  let pageIsGone = false
  window.webContents.on('render-process-gone', () => (pageIsGone = true))
  window.webContents.on('did-finish-load', () => (pageIsGone = false))

  window.on('close', (event) => {
    if (pageIsGone) return
    event.preventDefault()
    if (closing) return
    closing = true

    const finish = async (problem: string | null) => {
      clearTimeout(timer)
      ipcMain.removeListener(channels.readyToClose, onReady)
      if (problem) {
        const { response } = await dialog.showMessageBox(window, {
          type: 'warning',
          message: "Your latest changes couldn't be saved.",
          detail: problem,
          buttons: ['Go back', 'Close without saving'],
          defaultId: 0,
          cancelId: 0
        })
        if (response === 0) {
          closing = false
          cancelInstall()
          return
        }
      }
      window.destroy()
    }
    const onReady = (_event: unknown, problem: string | null) => void finish(problem)
    const timer = setTimeout(() => void finish('Saving is taking too long.'), savingTimeout)
    ipcMain.once(channels.readyToClose, onReady)
    window.webContents.send(channels.closing)
  })
}

function requestFile(args: readonly string[]): void {
  const path = args.slice(1).find((arg) => arg.toLowerCase().endsWith('.drva'))
  if (path) requestedFile = allowFile(path)
}

app.setAppUserModelId('us.durandal.duranva')

// Opening a file while the app is running passes it to the window that's already open.
if (!app.requestSingleInstanceLock()) app.quit()
else {
  requestFile(process.argv)
  app.on('second-instance', (_event, args) => {
    requestFile(args)
    if (!headless) {
      if (window.isMinimized()) window.restore()
      window.focus()
    }
    window.webContents.send(channels.fileRequested)
  })
  void app.whenReady().then(() => {
    startLog()
    Menu.setApplicationMenu(null)
    ipcMain.handle(channels.getDiagnostics, () => ({ system: describeSystem(), log: readLog() }))
    ipcMain.handle(channels.restartWindow, () => window.webContents.reload())
    ipcMain.handle(channels.getVersion, () => app.getVersion())
    ipcMain.handle(channels.paste, (event) => event.sender.paste())
    ipcMain.handle(channels.takeRequestedFile, () => {
      const path = requestedFile
      requestedFile = null
      return path
    })
    ipcMain.handle(channels.setFullScreen, (_event, on: boolean, edgeColour = '#EAEAEE') => {
      // Going full screen would show the hidden window that tests use.
      if (!headless) window.setFullScreen(on)
      // Hides the window buttons in the strip along the top of a presentation.
      window.setTitleBarOverlay(on ? { color: edgeColour, symbolColor: edgeColour, height: 20 } : titleBar)
    })
    ipcMain.handle(channels.setTitleBarColours, (_event, color: string, symbolColor: string) => {
      titleBar = { ...titleBar, color, symbolColor }
      window.setTitleBarOverlay(titleBar)
    })
    ipcMain.handle(channels.captureWindow, async () => (await window.webContents.capturePage()).toPNG())
    registerConnectionHandlers()
    registerServerHandlers()
    registerDemoHandlers()
    registerFileHandlers(() => window)
    registerExportHandlers(() => window)
    registerLibraryHandlers()
    registerSubjectHandlers()
    registerRecordingHandlers(() => window)
    registerUpdateHandlers(() => window)
    registerAgentHandlers(() => window)
    createWindow()
  })
  app.on('window-all-closed', () => app.quit())
}
