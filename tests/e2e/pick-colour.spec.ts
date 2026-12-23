import { at, draw, shapes } from './canvas'
import { expect, test } from './fixtures'

test('takes a colour from the drawing', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.getByRole('button', { name: 'Orange', exact: true }).click()
  await draw(page, 'Ellipse', [450, 200], [550, 260])
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  const pick = async () => {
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

test('picks any colour, and the dropper lets go over the picker', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [450, 250], [550, 330])
  const fill = shapes(page).first().locator('rect')
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.getByRole('button', { name: 'Pick a colour' }).click()
  const shades = (await page.getByRole('slider', { name: 'Shade' }).boundingBox())!
  // The top right is the hue at its strongest, and undoing goes back in one step.
  await page.mouse.move(shades.x + 20, shades.y + 80)
  await page.mouse.down()
  await page.mouse.move(shades.x + shades.width + 20, shades.y - 5, { steps: 5 })
  await page.mouse.up()
  const strongest = (await fill.getAttribute('fill'))!
  expect([strongest.includes('FF'), strongest.includes('00')]).toEqual([true, true])
  await page.getByRole('slider', { name: 'Hue' }).fill('0')
  await expect(fill).toHaveAttribute('fill', '#FF0000')
  await page.screenshot({ path: testInfo.outputPath('picker.png') })

  const dropper = page.getByRole('button', { name: 'Dropper' })
  const cover = page.locator('.colour-picker')
  await dropper.click()
  await cover.waitFor()
  await expect(dropper).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(...(await at(page, 700, 450)))
  await expect(cover.locator('span')).toBeVisible()
  // Coming back gives the ordinary mouse back, and the picker works again.
  await page.mouse.move(shades.x + 30, shades.y + 30, { steps: 3 })
  await expect(cover).toHaveCount(0)
  await expect(dropper).toHaveAttribute('aria-pressed', 'false')
  await expect(fill).toHaveAttribute('fill', '#FF0000')
  await page.mouse.click(shades.x + 1, shades.y + 1)
  await expect(fill).toHaveAttribute('fill', /^#F[C-F]F[C-F]F[C-F]$/)

  await dropper.click()
  await cover.waitFor()
  await page.mouse.click(600, 88)
  await expect(fill).toHaveAttribute('fill', '#007A33')
  await expect(page.getByRole('dialog', { name: 'Fill colour' })).toBeVisible()
})
