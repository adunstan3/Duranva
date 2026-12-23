import { at, draw, shapes } from './canvas'
import { expect, test } from './fixtures'

test('adds connected copies by clicking and dragging', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await page.locator('[data-connect="1"]').click()
  await expect(shapes(page)).toHaveCount(3)
  await page.locator('[data-connect="2"]').hover()
  await page.mouse.down()
  await page.mouse.move(...(await at(page, 650, 420)), { steps: 5 })
  await page.screenshot({ path: testInfo.outputPath('connect.png') })
  await page.mouse.up()
  await expect(shapes(page)).toHaveCount(5)
  // Dropping on a shape joins it instead.
  await page.locator('[data-connect="3"]').hover()
  await page.mouse.down()
  await page.mouse.move(...(await at(page, 300, 262)), { steps: 5 })
  await page.mouse.up()
  await expect(shapes(page)).toHaveCount(6)
  await page.screenshot({ path: testInfo.outputPath('joined.png') })
})
