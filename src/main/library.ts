import { mkdir, readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { app, ipcMain } from 'electron'
import { channels, type LibraryFile } from '../shared/api'
import { writeSafely } from './files'

const folder = () => join(app.getPath('userData'), 'library')
const fileName = /^([0-9a-f-]{36})\.drva$/

function pathOf(id: string): string {
  if (!fileName.test(`${id}.drva`)) throw new Error('Invalid library ID')
  return join(folder(), `${id}.drva`)
}

/** The user's own reusable items, each kept as a small drawing. */
export function registerLibraryHandlers(): void {
  ipcMain.handle(channels.listLibrary, async (): Promise<LibraryFile[]> => {
    const names = await readdir(folder()).catch(() => [])
    return Promise.all(
      names.flatMap((name) => {
        const id = fileName.exec(name)?.[1]
        return id ? [readFile(join(folder(), name)).then((data) => ({ id, data }))] : []
      })
    )
  })
  ipcMain.handle(channels.saveLibraryItem, async (_event, { id, data }: LibraryFile) => {
    await mkdir(folder(), { recursive: true })
    await writeSafely(pathOf(id), data)
  })
  ipcMain.handle(channels.removeLibraryItem, (_event, id: string) => rm(pathOf(id), { force: true }))
}
