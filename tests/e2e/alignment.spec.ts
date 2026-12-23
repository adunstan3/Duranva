import { at, draw, drag, expectBox, shapes } from './canvas'
import { expect, test } from './fixtures'

test('snaps to other shapes with guides, unless Ctrl is held', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await draw(page, 'Ellipse', [400, 300], [500, 400])
  await drag(page, [450, 350], [450, 154], false)
  await expect(page.getByTestId('guide').first()).toBeAttached()
  await page.screenshot({ path: testInfo.outputPath('guides.png') })
  await page.mouse.up()
  await expect(page.getByTestId('guide')).toHaveCount(0)
  await expectBox(shapes(page).nth(1), { x: 400, y: 100, width: 100, height: 100 })

  await page.keyboard.down('Control')
  await drag(page, [450, 150], [450, 154])
  await page.keyboard.up('Control')
  await expectBox(shapes(page).nth(1), { x: 400, y: 104, width: 100, height: 100 })
})

test('lines up a selection from the Align menu', async ({ page }) => {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await draw(page, 'Ellipse', [400, 300], [500, 400])
  await page.keyboard.press('Control+a')
  await page.getByRole('button', { name: 'Align', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Space evenly across' })).toBeDisabled()
  await page.getByRole('button', { name: 'Line up tops' }).click()
  await expectBox(shapes(page).nth(1), { x: 400, y: 100, width: 100, height: 100 })
})

test('shows the rulers when asked, and remembers that', async ({ page }) => {
  await expect(page.getByTestId('rulers')).toHaveCount(0)
  await page.mouse.click(...(await at(page, 400, 300)))
  await page.keyboard.press('Shift+R')
  await expect(page.locator('.ruler-x')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'New drawing' }).click()
  await expect(page.getByRole('button', { name: 'Rulers' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Rulers' }).click()
  await expect(page.getByTestId('rulers')).toHaveCount(0)
})
