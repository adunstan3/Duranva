import { draw, shapes } from './canvas'
import { expect, test } from './fixtures'

test('saves a named version and goes back to it', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  const open = async () => {
    await page.getByRole('button', { name: 'Tools', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Version history', exact: true }).click()
  }
  await open()
  await page.getByLabel('Version name').fill('Sent for review')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Restore Sent for review' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('versions.png') })
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await draw(page, 'Ellipse', [400, 200], [500, 260])
  await expect(shapes(page)).toHaveCount(2)
  await open()
  await page.getByRole('button', { name: 'Restore Sent for review' }).click()
  await expect(shapes(page)).toHaveCount(1)
})
