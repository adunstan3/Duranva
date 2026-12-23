import { randomUUID } from 'node:crypto'
import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { app, dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import { channels, type DraftInfo, type FileInfo, type OpenResult, type SaveRequest, type SaveResult } from '../shared/api'

const extension = '.drva'
const filters = [{ name: 'Duranva drawing', extensions: ['drva'] }]
const maximumRecent = 20

const draftsFolder = () => join(app.getPath('userData'), 'drafts')
const recentList = () => join(app.getPath('userData'), 'recent.json')

/**
 * Files the user has chosen, with the modified time last seen. The page can only read and write
 * these, so a flaw in the page can't reach the rest of the disk.
 */
const known = new Map<string, number>()

/** Writes to a temporary file first, so a crash or a full disk never damages the existing one. */
export async function writeSafely(path: string, data: Uint8Array | string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const temporary = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`)
  try {
    const file = await open(temporary, 'w')
    try {
      await file.writeFile(data)
      await file.sync()
    } finally {
      await file.close()
    }
    await rename(temporary, path)
  } catch (error) {
    await rm(temporary, { force: true })
    throw error
  }
}

const describe = async (path: string): Promise<FileInfo> => ({
  path,
  name: basename(path, extname(path)),
  modified: (await stat(path)).mtimeMs
})

export function explain(error: unknown): string {
  const code = (error as NodeJS.ErrnoException).code
  if (code === 'ENOENT') return 'The file is no longer there.'
  if (code === 'EACCES' || code === 'EPERM') return "Windows won't allow access to that file. It may be read-only."
  if (code === 'EBUSY') return 'Another program is using the file.'
  if (code === 'ENOSPC') return 'The disk is full.'
  return error instanceof Error ? error.message : String(error)
}

async function readRecent(): Promise<string[]> {
  try {
    const value: unknown = JSON.parse(await readFile(recentList(), 'utf8'))
    return Array.isArray(value) ? value.filter((path): path is string => typeof path === 'string') : []
  } catch {
    return []
  }
}

const writeRecent = (paths: string[]) => writeSafely(recentList(), JSON.stringify(paths.slice(0, maximumRecent)))

async function remember(file: FileInfo): Promise<void> {
  known.set(file.path, file.modified)
  const recent = await readRecent()
  if (recent[0] !== file.path) await writeRecent([file.path, ...recent.filter((path) => path !== file.path)])
}

/** Where Save starts: next to the last drawing, or in Documents if Windows can find it. */
export async function startingFolder(): Promise<string> {
  const [last] = await readRecent()
  if (last) return dirname(last)
  try {
    return app.getPath('documents')
  } catch {
    return app.getPath('home')
  }
}

export function allowFile(path: string): string {
  const full = resolve(path)
  if (!known.has(full)) known.set(full, 0)
  return full
}

function draftPath(id: string): string {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Invalid draft ID')
  return join(draftsFolder(), id + extension)
}

async function listDrafts(): Promise<DraftInfo[]> {
  const names = await readdir(draftsFolder()).catch(() => [])
  const drafts = await Promise.all(
    names
      .filter((name) => /^[0-9a-f-]{36}\.drva$/.test(name))
      .map(async (name) => ({
        id: basename(name, extension),
        modified: (await stat(join(draftsFolder(), name))).mtimeMs
      }))
  )
  return drafts.sort((a, b) => b.modified - a.modified)
}

export function registerFileHandlers(getWindow: () => BrowserWindow): void {
  ipcMain.handle(channels.listFiles, async () => {
    const found = await Promise.all((await readRecent()).map((path) => describe(path).catch(() => null)))
    const recent = found.filter((file) => file !== null)
    for (const file of recent) allowFile(file.path)
    return { recent, drafts: await listDrafts() }
  })

  ipcMain.handle(channels.openFile, async (_event, requested: string | null): Promise<OpenResult> => {
    let path = requested
    if (path === null) {
      const choice = await dialog.showOpenDialog(getWindow(), { filters, properties: ['openFile'] })
      if (choice.canceled || !choice.filePaths[0]) return { status: 'cancelled' }
      path = allowFile(choice.filePaths[0])
    }
    if (!known.has(path)) return { status: 'failed', message: 'Choose this file with Open first.' }
    try {
      const file = await describe(path)
      const data = await readFile(path)
      await remember(file)
      return { status: 'opened', file, data }
    } catch (error) {
      return { status: 'failed', message: explain(error) }
    }
  })

  ipcMain.handle(channels.saveFile, async (_event, request: SaveRequest): Promise<SaveResult> => {
    let { path } = request
    if (path === null) {
      const choice = await dialog.showSaveDialog(getWindow(), {
        filters,
        defaultPath: join(await startingFolder(), request.suggestedName + extension)
      })
      if (choice.canceled || !choice.filePath) return { status: 'cancelled' }
      path = choice.filePath.toLowerCase().endsWith(extension) ? choice.filePath : choice.filePath + extension
      path = resolve(path)
    } else {
      const expected = known.get(path)
      if (expected === undefined) return { status: 'failed', message: 'Choose where to save this file first.' }
      const actual = await stat(path).then((s) => s.mtimeMs, () => null)
      if (actual !== null && actual !== expected && !request.overwriteChanges) return { status: 'conflict' }
    }
    try {
      await writeSafely(path, request.data)
      const file = await describe(path)
      await remember(file)
      return { status: 'saved', file }
    } catch (error) {
      return { status: 'failed', message: explain(error) }
    }
  })

  ipcMain.handle(channels.forgetRecent, async (_event, path: string) =>
    writeRecent((await readRecent()).filter((other) => other !== path))
  )
  ipcMain.handle(channels.readDraft, (_event, id: string) => readFile(draftPath(id)).catch(() => null))
  ipcMain.handle(channels.writeDraft, (_event, id: string, data: Uint8Array) => writeSafely(draftPath(id), data))
  ipcMain.handle(channels.removeDraft, async (_event, id: string, recycle: boolean) => {
    if (recycle) await shell.trashItem(draftPath(id))
    else await rm(draftPath(id), { force: true })
  })
}
