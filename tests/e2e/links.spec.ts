import { draw, selection, shapes } from './canvas'
import { expect, test } from './fixtures'

test('linked copies follow their original', async ({ page }) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await page.keyboard.press('Control+Shift+D')
  await expect(shapes(page)).toHaveCount(2)
  await page.keyboard.press('Shift+ArrowDown')
  await shapes(page).nth(1).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Go to original' }).click()
  await expect(selection(page)).toHaveAttribute('width', '100')
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await expect(shapes(page).nth(0).locator('rect')).toHaveAttribute('fill', '#D32F2F')
  await expect(shapes(page).nth(1).locator('rect')).toHaveAttribute('fill', '#D32F2F')
})
