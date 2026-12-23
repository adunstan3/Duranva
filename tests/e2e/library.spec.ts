import { at, layer, shapes } from './canvas'
import { expect, test } from './fixtures'

test('adds, captions and searches for library symbols', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Library', exact: true }).click()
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

  await page.getByRole('button', { name: 'Layers', exact: true }).click()
  await expect(layer(page, 'Jamming 1')).toBeVisible()
  await page.mouse.click(...(await at(page, 800, 550)))
  await page.mouse.click(...(await at(page, 300, 200)))
  await expect(layer(page, 'Jamming 1')).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: testInfo.outputPath('symbols.png') })
})

test('favourites are kept at the top of the library', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  const favourites = page.locator('details', { has: page.locator('summary', { hasText: 'Favorites' }) })
  const yagi = favourites.getByRole('button', { name: 'Yagi' })
  await expect(favourites).toContainText('Right-click')
  await page.getByRole('button', { name: 'Yagi' }).click({ button: 'right' })
  await page.screenshot({ path: testInfo.outputPath('menu.png') })
  await page.getByRole('menuitem', { name: 'Add to favorites' }).click()
  await expect(page.getByRole('menu')).toHaveCount(0)
  await yagi.click()
  await expect(shapes(page)).toHaveCount(1)

  // Something the user saved can be one too.
  await page.getByRole('button', { name: 'Save selection', exact: true }).click()
  await page.getByRole('dialog').getByRole('textbox').fill('Mast')
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Mast', exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Add to favorites' }).click()
  await expect(favourites.getByRole('button', { name: 'Mast', exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('favourites.png') })

  await page.reload()
  await page.getByRole('button', { name: 'New drawing' }).click()
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await yagi.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Remove from favorites' }).click()
  await expect(yagi).toHaveCount(0)
  await expect(favourites.getByRole('button', { name: 'Mast', exact: true })).toBeVisible()
})
