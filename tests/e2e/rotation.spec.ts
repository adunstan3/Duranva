import { at, draw, drag, shapes } from './canvas'
import { expect, test } from './fixtures'

test('rotates by dragging and by typing, and types into turned shapes', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [300, 200], [500, 300])
  await drag(page, [400, 326], [500, 252])
  await expect(shapes(page).first()).toHaveAttribute('transform', 'rotate(270 400 250)')
  await page.keyboard.press('Control+z')
  await expect(shapes(page).first()).not.toHaveAttribute('transform')

  const rotation = page.getByLabel('Rotation')
  await rotation.fill('30')
  await rotation.press('Enter')
  await expect(shapes(page).first()).toHaveAttribute('transform', 'rotate(30 400 250)')

  await page.mouse.dblclick(...(await at(page, 400, 250)))
  await page.keyboard.type('Antenna farm')
  await page.screenshot({ path: testInfo.outputPath('editing.png') })
  await page.keyboard.press('Escape')
  await expect(page.locator('tspan')).toHaveText('Antenna farm')

  // Several things turn around their shared middle.
  await draw(page, 'Ellipse', [600, 200], [700, 300])
  await page.keyboard.press('Control+a')
  await page.screenshot({ path: testInfo.outputPath('turned.png') })
})
