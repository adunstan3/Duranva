import { draw, shapes } from './canvas'
import { expect, test } from './fixtures'

test('shows and hides a named set of objects', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await draw(page, 'Ellipse', [400, 200], [500, 260])
  await page.getByRole('button', { name: 'New set from selection' }).click()
  await page.getByLabel('Set name').fill('Threat')
  await page.getByLabel('Set name').press('Enter')
  await page.screenshot({ path: testInfo.outputPath('sets.png') })
  await page.getByRole('button', { name: 'Hide set Threat' }).click()
  await expect(shapes(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Show set Threat' }).click()
  await expect(shapes(page)).toHaveCount(2)
})
