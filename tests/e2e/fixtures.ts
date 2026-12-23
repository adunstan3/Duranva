import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, test as base, type ElectronApplication, type Page } from '@playwright/test'

interface Options {
  /** Stay on the home screen instead of starting a new drawing. */
  startAtHome: boolean
  /** Extra environment variables for the app. */
  environment: Record<string, string>
}

interface Fixtures {
  /** A throwaway folder for this test's settings, drafts and files. */
  folder: string
  /** Starts the built app with its window hidden. */
  launch: (...args: string[]) => Promise<ElectronApplication>
  app: ElectronApplication
  page: Page
}

/** The first page, once its interface has loaded and is listening for input. */
export async function firstPage(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow()
  await page.getByRole('button', { name: 'Help' }).waitFor()
  // The tutorial opens the first time. An offered update can cover it, so this isn't a real click.
  const skip = page.getByRole('dialog', { name: 'Tutorial', includeHidden: true }).getByRole('button', { name: 'Skip', includeHidden: true })
  if (await skip.count()) await skip.dispatchEvent('click')
  return page
}

/** Ends the app at once, as a crash would, without giving it a chance to save. */
export async function kill(app: ElectronApplication): Promise<void> {
  const closed = app.waitForEvent('close')
  // This skips the window's closing step. The connection drops before it can answer.
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  await closed
}

/** Answers the next Save or Open window, so that no real one appears. */
export const chooseFile = (app: ElectronApplication, path: string | null) =>
  app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: !path, filePath: path ?? '' })
    dialog.showOpenDialog = async () => ({ canceled: !path, filePaths: path ? [path] : [] })
  }, path)

export const test = base.extend<Options & Fixtures>({
  startAtHome: [false, { option: true }],
  environment: [{}, { option: true }],
  // eslint-disable-next-line no-empty-pattern
  folder: async ({}, use) => {
    const folder = await mkdtemp(join(tmpdir(), 'duranva-e2e-'))
    await use(folder)
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  },
  launch: async ({ folder, environment }, use) => {
    const running = new Set<ElectronApplication>()
    const errors: string[] = []
    const env = Object.fromEntries(
      Object.entries(process.env).filter((e): e is [string, string] => e[1] !== undefined)
    )
    delete env.ELECTRON_RUN_AS_NODE
    await use(async (...args) => {
      const app = await electron.launch({
        args: [resolve('.'), `--user-data-dir=${join(folder, 'profile')}`, ...args],
        env: { ...env, ...environment, DURANVA_HEADLESS: '1' }
      })
      running.add(app)
      app.on('window', (page) => page.on('pageerror', (error) => errors.push(error.stack ?? error.message)))
      app.on('close', () => running.delete(app))
      return app
    })
    await Promise.all([...running].map(kill))
    // A crash in the interface must fail the test, even if nothing it checked was affected.
    if (errors.length > 0) throw new Error(`The interface reported errors:\n${errors.join('\n')}`)
  },
  app: async ({ launch }, use) => {
    await use(await launch())
  },
  page: async ({ app, startAtHome }, use) => {
    const page = await firstPage(app)
    if (!startAtHome) {
      await page.getByRole('button', { name: 'New drawing' }).click()
      // It starts collapsed, but many tests look at the list of layers.
      await page.getByRole('button', { name: 'Layers', exact: true }).click()
    }
    await use(page)
  }
})

export { expect } from '@playwright/test'
