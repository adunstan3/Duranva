import type { Page } from '@playwright/test'
import { at, drag, shapes } from './canvas'
import { expect, firstPage, kill, test } from './fixtures'

const card = (page: Page) => page.getByRole('dialog', { name: 'Tutorial' })
const press = (page: Page, name: string) => card(page).getByRole('button', { name, exact: true }).click()

test('walks through the basics the first time, and is in the Help menu after that', async ({ launch }, testInfo) => {
  const app = await launch()
  const page = await app.firstWindow()
  const title = card(page).getByRole('heading')
  const done = card(page).getByRole('status')
  /** The ring is around the thing that the step is about. */
  const isRinged = async (selector: string) => {
    await expect(async () => {
      const [ring, target] = [(await page.locator('.tutorial-ring').boundingBox())!, (await page.locator(selector).first().boundingBox())!]
      expect(Math.abs(ring.x + ring.width / 2 - target.x - target.width / 2)).toBeLessThan(1)
      expect(Math.abs(ring.y + ring.height / 2 - target.y - target.height / 2)).toBeLessThan(1)
    }).toPass({ timeout: 2000 })
  }
  await expect(title).toHaveText('Welcome to Duranva')
  await page.screenshot({ path: testInfo.outputPath('welcome.png') })
  await press(page, 'Start')

  await expect(title).toHaveText('Draw a shape')
  await isRinged('.toolbar [aria-label="Rectangle"]')
  await page.screenshot({ path: testInfo.outputPath('draw.png') })
  await expect(done).toHaveCount(0)
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click()
  await drag(page, [500, 250], [700, 370])
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Next')

  await expect(title).toHaveText('Change how it looks')
  await isRinged('.properties')
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.getByRole('button', { name: 'Orange', exact: true }).click()
  await expect(done).toHaveText('✓ Done')
  await page.screenshot({ path: testInfo.outputPath('look.png') })
  await press(page, 'Next')

  await expect(title).toHaveText('Write in it')
  await page.mouse.dblclick(...(await at(page, 600, 310)))
  await page.keyboard.type('Radar')
  await page.mouse.click(...(await at(page, 200, 500)))
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Next')

  await expect(title).toHaveText('Connect it')
  await expect(page.locator('.tutorial-ring')).toHaveCount(0)
  await page.mouse.click(...(await at(page, 520, 270)))
  await isRinged('.connect-handle')
  await page.screenshot({ path: testInfo.outputPath('connect.png') })
  await page.mouse.click(...(await at(page, 722, 310)))
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Next')

  await expect(title).toHaveText('Use ready-made symbols')
  await isRinged('.panel-button >> nth=1')
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await page.getByRole('complementary', { name: 'Library' }).locator('.tile').first().click()
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Next')

  await expect(title).toHaveText('Look around')
  await isRinged('role=button[name="View"]')
  await press(page, 'Next')
  await expect(title).toHaveText('Set the classification')
  await isRinged('.workspace .marking-strip')
  await press(page, 'Next')
  await expect(title).toHaveText('Save and export')
  await isRinged('role=button[name="File"]')
  await press(page, 'Back')
  await expect(title).toHaveText('Set the classification')
  await press(page, 'Next')
  await press(page, 'Next')
  await isRinged('role=button[name="Help"]')
  await page.screenshot({ path: testInfo.outputPath('end.png') })
  await press(page, 'Finish')
  await expect(card(page)).toHaveCount(0)
  await expect(page.locator('.tutorial-ring')).toHaveCount(0)

  // It's remembered, also after closing the app.
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  await page.evaluate(() => new Promise((ready) => setTimeout(ready, 500)))
  await app.close()
  const next = await (await launch()).firstWindow()
  await expect(next.getByRole('main', { name: 'Home' })).toBeVisible()
  await expect(card(next)).toHaveCount(0)
  await next.getByRole('button', { name: 'Help' }).click()
  await next.getByRole('button', { name: 'Tutorial' }).click()
  await expect(card(next).getByRole('heading')).toHaveText('Welcome to Duranva')
})

test('can be skipped, and keeps the open drawing when started again', async ({ app }) => {
  const page = await app.firstWindow()
  await press(page, 'Skip')
  await expect(card(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'New drawing' }).click()
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click()
  await drag(page, [500, 250], [700, 370])

  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'Tutorial' }).click()
  await expect(card(page)).toContainText('The drawing you have open is kept.')
  await press(page, 'Start')
  await expect(card(page).getByRole('heading')).toHaveText('Draw a shape')
  await expect(shapes(page)).toHaveCount(0)
  // Going home hides it. The earlier drawing is still there.
  await page.getByRole('button', { name: 'Your files' }).click()
  await expect(card(page)).toHaveCount(0)
  await page.getByRole('region', { name: 'Drafts' }).getByRole('button', { name: /^Untitled/ }).last().click()
  await expect(shapes(page)).toHaveCount(1)
  await expect(card(page).getByRole('heading')).toHaveText('Draw a shape')
})

test('comes back if the app is closed before it was finished or skipped', async ({ launch }) => {
  const app = await launch()
  const page = await app.firstWindow()
  await expect(card(page)).toBeVisible()
  await kill(app)
  const next = await launch()
  await expect(card(await next.firstWindow())).toBeVisible()
  // The other tests start without it.
  await expect(card(await firstPage(next))).toHaveCount(0)
})
