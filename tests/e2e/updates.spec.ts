import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { drag, shapes } from './canvas'
import { chooseFile, expect, firstPage, kill, test as base } from './fixtures'

const installer = Buffer.from('MZ a stand-in for an installer')
const current = Buffer.from('MZ the installer of the running version')

/** A pretend release of version 9.0.0 on a local server. */
const test = base.extend<{ server: Server; checksum: string }>({
  checksum: createHash('sha512').update(installer).digest('base64'),
  server: async ({ checksum }, use) => {
    const file = 'Duranva-Setup-9.0.0.exe'
    const details = `version: 9.0.0\nreleaseNotes: |\n  # 9.0.0\n\n  - Rockets\n  - A faster start\nfiles:\n  - url: ${file}\n    sha512: ${checksum}\n    size: ${installer.length}\npath: ${file}\nsha512: ${checksum}\nreleaseDate: '2026-12-22T00:00:00.000Z'\n`
    const server = createServer((request, response) => {
      if (request.url?.startsWith('/latest.yml')) response.end(details)
      else if (request.url === `/${file}`) response.end(installer)
      else response.writeHead(404).end()
    })
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
    await use(server)
    server.closeAllConnections()
    await new Promise((closed) => server.close(closed))
  },
  environment: async ({ server, folder }, use) => {
    const config = join(folder, 'updates.yml')
    const { port } = server.address() as AddressInfo
    await writeFile(config, `provider: generic\nurl: http://127.0.0.1:${port}\nupdaterCacheDirName: updates\n`)
    const cache = join(folder, 'cache')
    await mkdir(join(cache, 'duranva-updater'), { recursive: true })
    await writeFile(join(cache, 'duranva-updater', 'installer.exe'), current)
    await use({ DURANVA_UPDATE_CONFIG: config, LOCALAPPDATA: cache })
  },
  // These start with the offer open. The message covers the rest of the app.
  page: async ({ app }, use) => use(await firstPage(app))
})

const offerIn = (page: Page) => page.getByRole('dialog', { name: "There's an update available" })

/** Writes down what the app would have started, instead of starting it. */
const catchInstaller = (app: ElectronApplication, record: string) =>
  app.evaluate((_electron, record) => {
    const { writeFileSync } = process.getBuiltinModule('node:fs')
    const child = { pid: 1, on: () => child, once: () => child, unref: () => {} }
    const fake = (path: string, args: string[]) => {
      writeFileSync(record, JSON.stringify({ path, args }))
      return child
    }
    Object.assign(process.getBuiltinModule('node:child_process'), { spawn: fake })
  }, record)

test('offers, downloads and installs an update, saving first', async ({ app, page, folder }) => {
  const record = join(folder, 'started.json')
  await catchInstaller(app, record)
  await offerIn(page).getByRole('button', { name: 'Not now' }).click()
  await page.getByRole('button', { name: 'New drawing' }).click()
  await page.keyboard.press('r')
  await drag(page, [300, 200], [400, 300])
  await expect(shapes(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Update to v9.0.0' }).click()
  // Checking again keeps the offer, and never starts the update by itself.
  await page.getByRole('button', { name: 'Check for updates' }).click()
  await expect(page.getByText('Version 9.0.0 is ready')).toBeVisible()
  expect(existsSync(record)).toBe(false)
  const closed = app.waitForEvent('close')
  await page.getByRole('button', { name: 'Update and restart' }).click()
  await closed

  const { path, args } = JSON.parse(await readFile(record, 'utf8')) as { path: string; args: string[] }
  expect(await readFile(path)).toEqual(installer)
  expect(args).toEqual(expect.arrayContaining(['--updated', '/S', '--force-run']))
  expect(await readdir(join(folder, 'profile', 'drafts'))).toHaveLength(1)

  // The version being replaced is kept, to go back to.
  const previous = join(folder, 'profile', 'previous-version')
  const [kept, ...others] = await readdir(previous)
  expect(kept).toMatch(/^Duranva-Setup-\d+\.\d+\.\d+\.exe$/)
  expect(others).toEqual([])
  expect(await readFile(join(previous, kept!))).toEqual(current)
})

test('says what is new at every start until it is installed', async ({ app, page, folder, launch }, testInfo) => {
  const offer = offerIn(page)
  await expect(offer).toContainText('Duranva 9.0.0 is ready')
  await expect(offer.getByRole('list', { name: 'What’s new' }).getByRole('listitem')).toHaveText(['Rockets', 'A faster start'])
  await expect(offer.getByRole('button', { name: 'Not now' })).toBeFocused()
  await page.screenshot({ path: testInfo.outputPath('offer.png') })
  await offer.getByRole('button', { name: 'Not now' }).click()
  await expect(offer).toHaveCount(0)
  // Looking again by hand shows the answer where it was asked, not in another window.
  await page.getByTitle('Version and updates').click()
  await page.getByRole('button', { name: 'Check for updates' }).click()
  await expect(page.getByText('Version 9.0.0 is ready')).toBeVisible()
  await expect(offer).toHaveCount(0)
  await kill(app)

  const again = await launch()
  const next = await firstPage(again)
  const record = join(folder, 'started.json')
  await catchInstaller(again, record)
  const closed = again.waitForEvent('close')
  await offerIn(next).getByRole('button', { name: 'Update', exact: true }).click()
  await closed
  expect(existsSync(record)).toBe(true)
})

test.describe('with a damaged download', () => {
  test.use({ checksum: createHash('sha512').update('something else').digest('base64') })
  test('refuses to install it', async ({ app, page, folder }) => {
    const record = join(folder, 'started.json')
    await catchInstaller(app, record)
    await offerIn(page).getByRole('button', { name: 'Update', exact: true }).click()
    await expect(offerIn(page).getByRole('status')).toContainText("couldn't be downloaded")
    expect(existsSync(record)).toBe(false)
  })
})

base('installs from a file, and only from an installer', async ({ app, page, folder }, testInfo) => {
  const record = join(folder, 'started.json')
  await catchInstaller(app, record)
  await page.getByRole('button', { name: 'Help' }).click()
  const updates = page.getByRole('dialog', { name: 'Help' })
  await updates.getByRole('button', { name: 'Version and updates' }).click()
  await updates.getByRole('button', { name: 'Check for updates' }).click()
  await expect(updates.getByRole('status')).toHaveText("This copy of Duranva can't check for updates online.")

  const wrong = join(folder, 'Duranva-Setup-9.0.0.exe')
  await writeFile(wrong, 'not a program')
  await chooseFile(app, wrong)
  await updates.getByRole('button', { name: 'Install from a file', exact: true }).click()
  await expect(updates.getByRole('status')).toContainText('Choose a file named like')
  await page.screenshot({ path: testInfo.outputPath('updates.png') })

  await writeFile(wrong, installer)
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false })
  })
  const closed = app.waitForEvent('close')
  await updates.getByRole('button', { name: 'Install from a file', exact: true }).click()
  await closed
  expect(JSON.parse(await readFile(record, 'utf8'))).toEqual({ path: wrong, args: ['--updated', '/S', '--force-run'] })
})

test('looks again every minute, and says so in the corner', async ({ server, launch }, testInfo) => {
  // Nothing new when the app starts.
  const [answer] = server.listeners('request') as ((...args: unknown[]) => void)[]
  let checks = 0
  let isOut = false
  server.removeAllListeners('request')
  server.on('request', (request, response) => {
    if (request.url?.startsWith('/latest.yml')) checks++
    if (isOut) answer!(request, response)
    else response.writeHead(404).end()
  })
  const page = await firstPage(await launch())
  await page.clock.install()
  await page.reload()
  await page.getByRole('button', { name: 'New drawing' }).click()
  await expect.poll(() => checks).toBeGreaterThan(0)
  const popup = page.getByRole('status', { name: 'Update' })
  const before = checks
  await page.clock.runFor(61_000)
  await expect.poll(() => checks).toBeGreaterThan(before)
  await expect(popup).toHaveCount(0)

  isOut = true
  await page.clock.runFor(61_000)
  await expect(popup).toContainText('Duranva 9.0.0 is available')
  await page.waitForTimeout(400)
  await page.screenshot({ path: testInfo.outputPath('popup.png') })
  // It doesn't get in the way of drawing, and there's nothing more to look for.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('r')
  await drag(page, [300, 200], [400, 300])
  await expect(shapes(page)).toHaveCount(1)
  const after = checks
  await page.clock.runFor(180_000)
  await page.waitForTimeout(300)
  expect(checks).toBe(after)

  await popup.getByRole('button', { name: 'See what’s new' }).click()
  await expect(offerIn(page).getByRole('listitem')).toHaveText(['Rockets', 'A faster start'])
  await offerIn(page).getByRole('button', { name: 'Not now' }).click()
  await expect(popup).toHaveCount(0)
})

base('starts normally without a connection', async ({ launch }) => {
  const page = await firstPage(await launch())
  await expect(page.getByRole('button', { name: 'Help' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('returns to the previous version, and keeps this one', async ({ folder, launch }, testInfo) => {
  const previous = join(folder, 'profile', 'previous-version')
  await mkdir(previous, { recursive: true })
  await writeFile(join(previous, 'Duranva-Setup-0.0.1.exe'), installer)
  await writeFile(join(previous, 'Duranva-Setup-0.0.0.txt'), 'something else')
  const app = await launch()
  const page = await firstPage(app)
  const record = join(folder, 'started.json')
  await catchInstaller(app, record)
  await offerIn(page).getByRole('button', { name: 'Not now' }).click()
  await page.getByTitle('Version and updates').click()
  const back = page.getByRole('button', { name: 'Return to version 0.0.1', exact: true })
  await expect(back).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('previous.png') })

  const answer = (response: number) =>
    app.evaluate(({ dialog }, response) => {
      dialog.showMessageBox = async () => ({ response, checkboxChecked: false })
    }, response)
  await answer(1)
  await back.click()
  await page.waitForTimeout(300)
  expect(existsSync(record)).toBe(false)

  await answer(0)
  const closed = app.waitForEvent('close')
  await back.click()
  await closed
  const path = join(previous, 'Duranva-Setup-0.0.1.exe')
  expect(JSON.parse(await readFile(record, 'utf8'))).toEqual({ path, args: ['--updated', '/S', '--force-run'] })
  expect(await readFile(path)).toEqual(installer)
  expect(await readdir(previous)).toHaveLength(2)
})
