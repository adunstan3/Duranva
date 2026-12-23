import { at, draw, shapes } from './canvas'
import { expect, test } from './fixtures'

test('gives one shape the look of another with the keyboard', async ({ page }) => {
  await draw(page, 'Rectangle', [200, 200], [300, 260])
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await page.locator('.canvas').press('Control+Shift+C')
  await draw(page, 'Ellipse', [420, 200], [520, 260])
  await page.mouse.click(...(await at(page, 470, 230)))
  await page.keyboard.press('Control+Shift+V')
  await expect(shapes(page).nth(1).locator('ellipse')).toHaveAttribute('fill', '#D32F2F')
  await expect(shapes(page)).toHaveCount(2)
})
