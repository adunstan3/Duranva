import { draw } from './canvas'
import { expect, test } from './fixtures'

test('sets a map scale from a line and shows real distances', async ({ page }, testInfo) => {
  await draw(page, 'Line', [200, 300], [400, 300])
  await page.getByRole('tab', { name: 'Details' }).click()
  await page.getByRole('button', { name: 'Set the map scale…' }).click()
  await page.getByRole('spinbutton', { name: 'Distance' }).fill('10')
  await page.getByRole('button', { name: 'Set scale' }).click()
  await expect(page.locator('.measure')).toHaveText('10 km')
  await page.getByRole('checkbox', { name: 'Show on the drawing' }).check()
  await expect(page.locator('.canvas tspan')).toHaveText('10 km')

  await page.getByRole('tab', { name: 'Library' }).click()
  await page.getByRole('button', { name: 'Range rings', exact: true }).click()
  await page.getByRole('tab', { name: 'Details' }).click()
  await page.getByRole('checkbox', { name: 'Show on the drawing' }).check()
  await page.screenshot({ path: testInfo.outputPath('scale.png') })
})

test('keeps data with an object and can show it', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [500, 320])
  await page.getByRole('tab', { name: 'Details' }).click()
  await page.getByRole('button', { name: 'Add field' }).click()
  await page.getByLabel('Field 1 name').fill('Frequency')
  await page.getByLabel('Field 1 value').fill('225 MHz')
  await page.getByLabel('Field 1 value').press('Enter')
  await page.getByRole('checkbox', { name: 'Show on the drawing' }).check()
  await expect(page.locator('.canvas tspan')).toHaveText('Frequency: 225 MHz')
  await page.screenshot({ path: testInfo.outputPath('data.png') })
  await page.getByRole('button', { name: 'Remove field 1' }).click()
  await expect(page.locator('.canvas tspan')).toHaveCount(0)
})
