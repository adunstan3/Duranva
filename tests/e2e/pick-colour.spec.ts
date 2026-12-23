import { at, draw, shapes } from './canvas'
import { expect, test } from './fixtures'

test('takes a colour from the drawing', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.getByRole('button', { name: 'Orange', exact: true }).click()
  await draw(page, 'Ellipse', [450, 200], [550, 260])
  const pick = async () => {
    await page.getByRole('button', { name: 'Fill', exact: true }).click()
    await page.getByRole('button', { name: 'Pick from the drawing' }).click()
    await page.locator('.colour-picker').waitFor()
  }
  const fill = shapes(page).nth(1).locator('ellipse')
  const before = (await fill.getAttribute('fill'))!
  await pick()
  await page.keyboard.press('Escape')
  await expect(page.locator('.colour-picker')).toHaveCount(0)
  await expect(fill).toHaveAttribute('fill', before)

  await pick()
  await page.mouse.move(...(await at(page, 300, 230)))
  await expect(page.locator('.colour-picker span')).toHaveText('#F57C00')
  await page.screenshot({ path: testInfo.outputPath('pick.png') })
  await page.mouse.down()
  await page.mouse.up()
  await expect(fill).toHaveAttribute('fill', '#F57C00')
})
