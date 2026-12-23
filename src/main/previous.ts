import { copyFile, mkdir, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import { installerVersion } from '../shared/installer'
import { log } from './log'

export interface Installer {
  readonly path: string
  readonly version: string
}

const folder = () => join(app.getPath('userData'), 'previous-version')

/** Every Duranva installer leaves a copy of itself here, so this is the version that's running. */
const currentInstaller = () => join(process.env.LOCALAPPDATA ?? '', 'duranva-updater', 'installer.exe')

/** The version that was used before this one, if its installer was kept. */
export async function previousInstaller(): Promise<Installer | null> {
  const names = await readdir(folder()).catch(() => [])
  for (const name of names) {
    const version = installerVersion(name)
    if (version && version !== app.getVersion()) return { path: join(folder(), name), version }
  }
  return null
}

/**
 * Keeps the installer of the running version, so that it's possible to go back to it after changing
 * to another. `next` is the installer about to be started, which mustn't be removed.
 */
export async function keepCurrentInstaller(next?: string): Promise<void> {
  const name = `Duranva-Setup-${app.getVersion()}.exe`
  try {
    await mkdir(folder(), { recursive: true })
    await copyFile(currentInstaller(), join(folder(), name))
    for (const other of await readdir(folder())) {
      const path = join(folder(), other)
      if (other !== name && path !== next) await rm(path, { force: true })
    }
  } catch (error) {
    // Not being able to go back is no reason to refuse an update.
    log('previous version', String(error))
  }
}
