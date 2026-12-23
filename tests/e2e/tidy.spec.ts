import { at, draw, shapes } from './canvas'
import { expect, test } from './fixtures'

test('tidies a messy diagram in one click', async ({ page }, testInfo) => {
  const places = [[180, 330], [330, 180], [420, 440], [560, 120], [600, 300], [800, 390]] as const
  for (const [i, [x, y]] of places.entries()) {
    await page.locator('.canvas').press('Escape')
    await draw(page, i === 4 ? 'Diamond' : 'Rectangle', [x, y], [x + 110, y + 60])
    await page.keyboard.press('Enter')
    await page.keyboard.type(`Node ${i + 1}`)
    await page.keyboard.press('Escape')
  }
  for (const [from, to] of [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [4, 5], [3, 5], [0, 5]] as const) {
    await page.locator('.canvas').press('a')
    const [a, b] = [places[from], places[to]]
    await page.mouse.move(...(await at(page, a[0] + 108, a[1] + 30)))
    await page.mouse.down()
    await page.mouse.move(...(await at(page, b[0] + 4, b[1] + 30)), { steps: 4 })
    await page.mouse.up()
  }
  await expect(shapes(page)).toHaveCount(14)
  await page.locator('.canvas').press('Escape')
  await page.screenshot({ path: testInfo.outputPath('messy.png') })
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Tidy up' }).click()
  await page.locator('.canvas').press('Shift+Digit1')
  await page.screenshot({ path: testInfo.outputPath('tidy.png') })
  await page.keyboard.press('Control+z')
  await expect(shapes(page).nth(0).locator('rect')).toHaveAttribute('x', '180')
})
