import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Page } from '@playwright/test'
import { draw } from './canvas'
import { expect, test as base } from './fixtures'

/** Stands in for the internet. */
const test = base.extend<{ internet: Server; requests: string[] }>({
  // eslint-disable-next-line no-empty-pattern
  requests: async ({}, use) => use([]),
  internet: async ({ requests }, use) => {
    const server = createServer((request, response) => {
      requests.push(`${request.method} ${request.url}`)
      response.end()
    })
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
    await use(server)
    server.closeAllConnections()
    await new Promise((closed) => server.close(closed))
  },
  environment: async ({ internet }, use) => use({ DURANVA_CONNECTION_CHECK: `http://127.0.0.1:${(internet.address() as AddressInfo).port}/` })
})

const strip = (page: Page) => page.locator('.marking-strip').first()
const choose = async (page: Page, name: string) => {
  await strip(page).click({ button: 'right' })
  await page.getByRole('menuitemradio', { name, exact: true }).click()
}

test('asks before marking something above CUI while online', async ({ page, requests }, testInfo) => {
  await expect.poll(() => requests.length).toBeGreaterThan(0)
  await choose(page, 'CUI')
  await expect(strip(page)).toHaveText('CUI')

  const warning = page.getByRole('dialog', { name: "You're connected to the internet" })
  await choose(page, 'SECRET')
  await expect(warning).toContainText('Are you sure you want to mark it SECRET?')
  await page.screenshot({ path: testInfo.outputPath('online.png') })
  await warning.getByRole('button', { name: 'Cancel' }).click()
  await expect(warning).toHaveCount(0)
  await expect(strip(page)).toHaveText('CUI')

  await choose(page, 'Something else')
  await page.getByRole('textbox', { name: 'Marking', exact: true }).fill('COMPANY PROPRIETARY')
  await page.getByRole('button', { name: 'Apply' }).click()
  await warning.getByRole('button', { name: 'Mark as COMPANY PROPRIETARY' }).click()
  await expect(strip(page)).toHaveText('COMPANY PROPRIETARY')
  await page.keyboard.press('Control+z')
  await expect(strip(page)).toHaveText('CUI')

  // A section that raises the drawing asks about both at once.
  await draw(page, 'Section', [50, 150], [400, 350])
  const box = (await page.locator('.canvas .marking rect').first().boundingBox())!
  await page.mouse.click(box.x + box.width / 4, box.y + box.height / 2, { button: 'right' })
  await page.getByRole('menuitemradio', { name: 'SECRET', exact: true }).click()
  const raise = page.getByRole('dialog', { name: 'Raise the whole drawing?' })
  await expect(raise).toContainText('connected to the internet')
  await page.screenshot({ path: testInfo.outputPath('raise.png') })
  await raise.getByRole('button', { name: 'Change both to SECRET' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(strip(page)).toHaveText('SECRET')

  // Nothing about the drawing was sent.
  expect(new Set(requests)).toEqual(new Set(['HEAD /']))
})
