import { at, draw, selection, shapes } from './canvas'
import { expect, test } from './fixtures'

test('draws freehand and highlights, stroke after stroke', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [350, 200], [550, 300])
  await page.keyboard.press('b')
  await page.getByLabel('Width').fill('6')
  await page.getByLabel('Width').press('Enter')
  const loop = Array.from({ length: 40 }, (_, i) => [450 + 160 * Math.cos(i / 6), 250 + 100 * Math.sin(i / 6)] as const)
  await page.mouse.move(...(await at(page, ...loop[0]!)))
  await page.mouse.down()
  for (const point of loop) await page.mouse.move(...(await at(page, ...point)))
  await page.mouse.up()
  await expect(shapes(page)).toHaveCount(2)
  await expect(selection(page)).toHaveCount(0)

  // The tool stays on for the next stroke.
  await page.mouse.click(...(await at(page, 250, 420)))
  await expect(shapes(page)).toHaveCount(3)

  await page.locator('.canvas').press('m')
  await page.keyboard.down('Shift')
  await page.mouse.move(...(await at(page, 330, 420)))
  await page.mouse.down()
  await page.mouse.move(...(await at(page, 600, 426)), { steps: 4 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await expect(shapes(page)).toHaveCount(4)
  await page.screenshot({ path: testInfo.outputPath('pen.png') })

  // A line can be filled in, but a highlight can't.
  await page.keyboard.press('Escape')
  const fill = page.getByRole('button', { name: 'Fill', exact: true })
  await page.mouse.click(...(await at(page, 450, 420)))
  await expect(page.getByRole('toolbar', { name: 'Properties' }).getByRole('button', { name: 'Line', exact: true })).toBeVisible()
  await expect(fill).toHaveCount(0)
  await page.mouse.click(...(await at(page, 250, 420)))
  await expect(fill).toBeVisible()

  // Something inside a loop can still be picked.
  await page.mouse.click(...(await at(page, 450, 250)))
  await expect(page.getByLabel('Layers').getByText('Rectangle 1').first()).toBeVisible()
  await expect(selection(page)).toHaveAttribute('width', '200')
})
