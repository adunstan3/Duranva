import { spawn, type ChildProcess } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, type Browser, type ElectronApplication, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { expect, firstPage, test as base } from './fixtures'

interface LocalServer {
  readonly port: string
  stop(): Promise<void>
  start(): Promise<void>
}

/** The real local server, on a free port. Its data outlives a restart. */
export const test = base.extend<{ server: LocalServer; enter: (person: string) => Promise<{ app: ElectronApplication; page: Page }>; browser: Browser; visit: (person: string) => Promise<Page> }>({
  startAtHome: true,
  server: async ({ folder }, use) => {
    let child: ChildProcess | null = null
    let port = '0'
    const server = {
      get port() {
        return port
      },
      async start() {
        child = spawn(process.execPath, ['dist/local-server/main.mjs'], {
          env: { ...process.env, DURANVA_SERVER_PORT: port, DURANVA_SERVER_DATA: join(folder, 'server') },
          stdio: ['ignore', 'pipe', 'inherit']
        })
        port = await new Promise<string>((resolve, reject) => {
          child!.stdout!.on('data', (text) => {
            const found = /127\.0\.0\.1:(\d+)/.exec(String(text))?.[1]
            if (found) resolve(found)
          })
          child!.once('exit', () => reject(new Error("The server didn't start.")))
        })
      },
      async stop() {
        const stopped = new Promise((done) => child!.once('exit', done))
        child!.kill()
        await stopped
      }
    }
    await server.start()
    await use(server)
    await server.stop()
  },
  environment: async ({ server }, use) => use({ DURANVA_SERVER: `http://127.0.0.1:${server.port}` }),
  enter: async ({ launch, folder }, use) =>
    use(async (person) => {
      const app = await launch(`--user-data-dir=${join(folder, person)}`)
      const page = await firstPage(app)
      await page.getByRole('button', { name: `Sign in as ${person}` }).click()
      await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
      return { app, page }
    }),
  // Edge is on every Windows computer. Its window stays hidden.
  // eslint-disable-next-line no-empty-pattern
  browser: async ({}, use) => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true })
    await use(browser)
    await browser.close()
  },
  /** Someone on the website, in a browser of their own. */
  visit: async ({ browser, server }, use) => {
    const errors: string[] = []
    await use(async (person) => {
      const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
      page.on('pageerror', (error) => errors.push(error.stack ?? error.message))
      // Such as something that the server's rules for the page don't allow.
      page.on('console', (message) => message.type() === 'error' && /Content Security|Refused/.test(message.text()) && errors.push(message.text()))
      await page.goto(`http://127.0.0.1:${server.port}`)
      const skip = page.getByRole('dialog', { name: 'Tutorial' }).getByRole('button', { name: 'Skip' })
      await page.getByRole('button', { name: `Sign in as ${person}`, includeHidden: true }).waitFor()
      if (await skip.count()) await skip.click()
      await page.getByRole('button', { name: `Sign in as ${person}` }).click()
      await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
      return page
    })
    if (errors.length > 0) throw new Error(`The website reported errors:\n${errors.join('\n')}`)
  }
})

/** How many elements a saved drawing has. */
export const countIn = async (path: string) =>
  (JSON.parse(strFromU8(unzipSync(await readFile(path))['document.json']!)) as { elements: unknown[] }).elements.length

export const status = (page: Page) => page.locator('.bar-end [role=status]')
export const goHome = (page: Page) => page.getByRole('button', { name: 'Your files' }).click()
export const openTab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click()
export const sharedIn = (page: Page) => page.getByRole('region', { name: 'Shared drawings' })
/** Its row in the file browser, wherever it's listed first. */
export const fileRow = (page: Page, name: string) => page.locator('button.file').filter({ hasText: new RegExp(`^${name}`) }).first()
export const openShared = (page: Page, name: string) => fileRow(page, name).dblclick()
export const refresh = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')))

export async function share(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill(name)
  await page.getByRole('button', { name: 'Upload and share' }).click()
  await expect(page.getByRole('dialog', { name: `Share “${name}”` })).toBeVisible()
}
export async function invite(page: Page, person: string, role: string): Promise<void> {
  await page.getByRole('combobox', { name: 'What they can do' }).selectOption(role)
  await page.getByRole('textbox', { name: 'Find people' }).fill(person)
  await page.getByRole('button', { name: `Share with ${person}` }).click()
  await expect(page.getByRole('list', { name: 'Shared with' })).toContainText(person)
}
export const closeDialog = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
