import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, Menu } from 'electron'
import icon from '../../branding/durandal-app-icon.ico?asset'
import { channels } from '../shared/api'

// End-to-end tests set this so that no window ever appears on the developer's screen.
const headless = process.env.DURANVA_HEADLESS === '1'

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 600,
    show: false,
    icon,
    title: 'Duranva',
    backgroundColor: '#EAEAEE',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Windows slows hidden windows to about one frame a second. Rendering off-screen avoids that.
      offscreen: headless,
      backgroundThrottling: !headless
    }
  })

  if (!headless) window.once('ready-to-show', () => window.show())

  // The app is offline and single-page: never open windows or leave the page.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (!app.isPackaged && devUrl) void window.loadURL(devUrl)
  else void window.loadFile(join(__dirname, '../renderer/index.html'))
}

app.setAppUserModelId('us.durandal.duranva')

void app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  ipcMain.handle(channels.getVersion, () => app.getVersion())
  ipcMain.handle(channels.paste, (event) => event.sender.paste())
  createWindow()
})

app.on('window-all-closed', () => app.quit())
