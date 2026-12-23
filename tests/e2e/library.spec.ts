import { at, layer, shapes } from './canvas'
import { expect, test } from './fixtures'

test('adds, captions and searches for library symbols', async ({ page }, testInfo) => {
  await page.getByRole('tab', { name: 'Library' }).click()
  const library = page.getByRole('complementary', { name: 'Library' })
  await library.getByRole('button', { name: 'Yagi' }).click()
  await expect(shapes(page)).toHaveCount(1)
  await page.screenshot({ path: testInfo.outputPath('library.png') })
  await page.keyboard.press('F2')
  await page.keyboard.type('144 MHz')
  await page.keyboard.press('Escape')
  await expect(page.locator('.canvas tspan')).toHaveText('144 MHz')

  await library.getByLabel('Search the library').fill('jamming')
  await library.getByLabel('Side').selectOption('H')
  await library.getByLabel('Unit size').selectOption('-E')
  await library.getByRole('button', { name: 'Jamming', exact: true }).dragTo(page.locator('.canvas'), { targetPosition: { x: 300, y: 200 } })
  await expect(shapes(page)).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Fill' })).toHaveCount(0)

  await page.getByRole('tab', { name: 'Layers' }).click()
  await expect(layer(page, 'Jamming 1')).toBeVisible()
  await page.mouse.click(...(await at(page, 800, 550)))
  await page.mouse.click(...(await at(page, 300, 200)))
  await expect(layer(page, 'Jamming 1')).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: testInfo.outputPath('symbols.png') })
})
