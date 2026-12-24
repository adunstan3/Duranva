import { randomUUID } from 'node:crypto'
import { rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { channels, type ExportFile, type ExportResult, type ExportType } from '../shared/api'
import { explain, markedPath, startingFolder, writeSafely } from './files'

const typeNames: Record<ExportType, string> = { drva: 'Duranva drawing', png: 'PNG image', pdf: 'PDF document', svg: 'SVG drawing', pptx: 'PowerPoint presentation', tex: 'LaTeX file', drvapack: 'Duranva library pack', zip: 'Feedback report' }

/** Removes characters that Windows doesn't allow in file names. */
const safeName = (name: string) =>
  // eslint-disable-next-line no-control-regex
  name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/, '') || 'Untitled'

async function chooseFile(window: BrowserWindow, name: string, type: ExportType, mark?: string | null): Promise<string | null> {
  const { canceled, filePath } = await dialog.showSaveDialog(window, {
    filters: [{ name: typeNames[type], extensions: [type] }],
    defaultPath: join(await startingFolder(), `${safeName(name)}.${type}`)
  })
  if (canceled || !filePath) return null
  return markedPath(filePath.toLowerCase().endsWith(`.${type}`) ? filePath : `${filePath}.${type}`, mark)
}

/** Finds a name that isn't taken, so exporting several pages never replaces anything. */
export async function freePath(folder: string, name: string, type: ExportType, taken = new Set<string>()): Promise<string> {
  for (let i = 1; ; i++) {
    const path = join(folder, `${safeName(name)}${i > 1 ? ` (${i})` : ''}.${type}`)
    const exists = await stat(path).then(() => true, () => false)
    if (!exists && !taken.has(path.toLowerCase())) return path
  }
}

/** Loads a page made by the app into a hidden window, for as long as it takes to use it. */
async function withPage<T>(html: string, use: (window: BrowserWindow) => Promise<T>): Promise<T> {
  const path = join(app.getPath('temp'), `duranva-${randomUUID()}.html`)
  const window = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  try {
    await writeFile(path, html)
    await window.loadFile(path)
    await window.webContents.executeJavaScript('document.fonts.ready.then(() => true)')
    return await use(window)
  } finally {
    window.destroy()
    await rm(path, { force: true })
  }
}

export const printToPdf = (html: string): Promise<Uint8Array> =>
  withPage(html, (window) => window.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true }))

const attempt = (task: () => Promise<ExportResult>): Promise<ExportResult> =>
  task().catch((error: unknown) => ({ status: 'failed', message: explain(error) }))

export function registerExportHandlers(getWindow: () => BrowserWindow): void {
  ipcMain.handle(channels.exportFiles, (_event, type: ExportType, files: readonly ExportFile[], mark?: string | null) =>
    attempt(async () => {
      if (files.length === 1) {
        const path = await chooseFile(getWindow(), files[0]!.name, type, mark)
        if (!path) return { status: 'cancelled' }
        await writeSafely(path, files[0]!.data)
        return { status: 'done', path }
      }
      const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
        title: `Choose a folder for ${files.length} files`,
        buttonLabel: 'Export here',
        defaultPath: await startingFolder(),
        properties: ['openDirectory', 'createDirectory']
      })
      const [folder] = filePaths
      if (canceled || !folder) return { status: 'cancelled' }
      const taken = new Set<string>()
      for (const { name, data } of files) {
        const path = await freePath(folder, name, type, taken)
        taken.add(path.toLowerCase())
        await writeSafely(path, data)
      }
      return { status: 'done', path: folder }
    })
  )

  ipcMain.handle(channels.exportPdf, (_event, name: string, html: string, mark?: string | null) =>
    attempt(async () => {
      const path = await chooseFile(getWindow(), name, 'pdf', mark)
      if (!path) return { status: 'cancelled' }
      await writeSafely(path, await printToPdf(html))
      return { status: 'done', path }
    })
  )

  ipcMain.handle(channels.print, (_event, html: string, landscape: boolean) =>
    attempt(() =>
      withPage(
        html,
        (window) =>
          new Promise<ExportResult>((resolve) => {
            window.webContents.print({ silent: false, printBackground: true, landscape }, (success, reason) => {
              if (success) resolve({ status: 'done' })
              else if (/cancel/i.test(reason)) resolve({ status: 'cancelled' })
              else resolve({ status: 'failed', message: `Windows couldn't print this. ${reason}` })
            })
          })
      )
    )
  )
}
