import { appendFile, copyFile, mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, dialog, ipcMain, session, shell, type BrowserWindow } from 'electron'
import { channels, type ExportResult, type RecordingType } from '../shared/api'
import { explain, startingFolder } from './files'

/** Recordings are written here as they're made, so even a crash doesn't lose one. */
const folder = () => join(app.getPath('userData'), 'recordings')

const validName = /^Duranva recording \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.(mp4|webm)$/

function pathOf(name: string): string {
  if (!validName.test(name)) throw new Error('Invalid recording name')
  return join(folder(), name)
}

function newName(type: RecordingType): string {
  const now = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  const date = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('-')
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(two).join('.')
  return `Duranva recording ${date} ${time}.${type}`
}

export function registerRecordingHandlers(getWindow: () => BrowserWindow): void {
  // Always records the app's own page, never the screen or another window.
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    const page = getWindow().webContents.mainFrame
    callback(request.frame === page ? { video: page } : {})
  })

  ipcMain.handle(channels.startRecording, async (_event, type: RecordingType) => {
    const name = newName(type)
    await mkdir(folder(), { recursive: true })
    await writeFile(pathOf(name), '')
    return name
  })
  ipcMain.handle(channels.writeRecording, (_event, name: string, data: Uint8Array) => appendFile(pathOf(name), data))
  ipcMain.handle(channels.listRecordings, async () =>
    (await readdir(folder()).catch(() => [])).filter((name) => validName.test(name)).sort()
  )
  ipcMain.handle(channels.saveRecording, async (_event, name: string): Promise<ExportResult> => {
    try {
      const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), {
        filters: [{ name: 'Video', extensions: [name.split('.').at(-1)!] }],
        defaultPath: join(await startingFolder(), name)
      })
      if (canceled || !filePath) return { status: 'cancelled' }
      await copyFile(pathOf(name), filePath)
      await rm(pathOf(name), { force: true })
      return { status: 'done', path: filePath }
    } catch (error) {
      return { status: 'failed', message: explain(error) }
    }
  })
  ipcMain.handle(channels.removeRecording, (_event, name: string) => shell.trashItem(pathOf(name)))
}
