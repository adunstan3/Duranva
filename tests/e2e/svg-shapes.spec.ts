import { resolve } from 'node:path'
import { selection, shapes } from './canvas'
import { expect, test } from './fixtures'

test('turns an SVG picture into shapes, safely and in one step', async ({ page }, testInfo) => {
  await page.getByLabel('Image files').setInputFiles(resolve('tests/e2e/samples/drawing.svg'))
  await expect(shapes(page)).toHaveCount(1)
  await page.screenshot({ path: testInfo.outputPath('picture.png') })
  await shapes(page).first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Turn into shapes' }).click()
  await expect(page.getByText('Turned into 10 shapes')).toBeVisible()
  await expect(shapes(page)).toHaveCount(10)
  await expect(selection(page)).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('shapes.png') })
  await expect(page.locator('.canvas tspan')).toHaveText(['Relay', 'second line', 'right'])
  expect(await page.evaluate(() => ['ranOnload', 'ranScript', 'ranClick'].filter((name) => name in window))).toEqual([])
  await page.keyboard.press('Control+z')
  await expect(shapes(page)).toHaveCount(1)
})
