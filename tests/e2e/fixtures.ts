import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, test as base, type ElectronApplication, type Page } from '@playwright/test'

/** Launches the built app with its window hidden and a throwaway profile. */
export const test = base.extend<{ app: ElectronApplication; page: Page }>({
  // eslint-disable-next-line no-empty-pattern
  app: async ({}, use) => {
    const profile = await mkdtemp(join(tmpdir(), 'duranva-e2e-'))
    const env = Object.fromEntries(
      Object.entries(process.env).filter((e): e is [string, string] => e[1] !== undefined)
    )
    delete env.ELECTRON_RUN_AS_NODE
    const app = await electron.launch({
      args: [resolve('.'), `--user-data-dir=${profile}`],
      env: { ...env, DURANVA_HEADLESS: '1' }
    })
    await use(app)
    await app.close()
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  },
  page: async ({ app }, use) => {
    const page = await app.firstWindow()
    // The version arrives only after the interface has loaded and is listening for input.
    await page.getByText(/^v\d/).waitFor()
    await use(page)
  }
})

export { expect } from '@playwright/test'
