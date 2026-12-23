import { appendFileSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs'
import { homedir, release, totalmem, version } from 'node:os'
import { join } from 'node:path'
import { app, screen, type BrowserWindow } from 'electron'
import { withoutHome } from '../shared/privacy'

/** The log starts again at this size, and one older part is kept. */
const maximumSize = 500_000

const folder = () => join(app.getPath('userData'), 'logs')
const currentLog = () => join(folder(), 'duranva.log')
const olderLog = () => join(folder(), 'duranva.old.log')

const clean = (text: string) => withoutHome(text, homedir())

/** Notes something for a feedback report. It stays on this computer. Failing to write is never a problem. */
export function log(kind: string, text: string): void {
  try {
    mkdirSync(folder(), { recursive: true })
    const size = statSync(currentLog(), { throwIfNoEntry: false })?.size ?? 0
    if (size > maximumSize) renameSync(currentLog(), olderLog())
    appendFileSync(currentLog(), `${new Date().toISOString()} ${kind}: ${clean(text).slice(0, 5000)}\n`)
  } catch {
    // There's nowhere to report this.
  }
}

export function startLog(): void {
  log('start', `Duranva ${app.getVersion()}`)
  // Only watches: the app still ends, as it would without this.
  process.on('uncaughtExceptionMonitor', (error) => log('main error', error.stack ?? String(error)))
}

export function logWindow(window: BrowserWindow): void {
  window.webContents.on('console-message', ({ level, message, sourceId, lineNumber }) => {
    if (level === 'error') log('error', `${message} (${sourceId}:${lineNumber})`)
  })
  window.webContents.on('render-process-gone', (_event, { reason, exitCode }) => log('page gone', `${reason} ${exitCode}`))
}

function read(path: string): string {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

export const readLog = (): string => read(olderLog()) + read(currentLog())

/** What a developer needs to know about this computer. Nothing here says whose it is. */
export function describeSystem(): string {
  const displays = screen.getAllDisplays().map(({ size, scaleFactor }) => `${size.width}x${size.height} at ${Math.round(scaleFactor * 100)}%`)
  return [
    `Duranva ${app.getVersion()} (Electron ${process.versions.electron})`,
    `${version()} ${release()}, ${process.arch}`,
    `Memory: ${Math.round(totalmem() / 2 ** 30)} GB`,
    `Screens: ${displays.join(', ')}`,
    `Language: ${app.getLocale()}`
  ].join('\n')
}
