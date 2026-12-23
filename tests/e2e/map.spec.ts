import type { Page } from '@playwright/test'
import { at, draw, selection } from './canvas'
import { expect, test } from './fixtures'

const rightClick = async (page: Page, x: number, y: number) => page.mouse.click(...(await at(page, x, y)), { button: 'right' })

test('sets a map scale from a line and shows real distances', async ({ page }, testInfo) => {
  await draw(page, 'Line', [200, 300], [400, 300])
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Map scale', exact: true }).click()
  await page.getByRole('spinbutton', { name: 'Distance' }).fill('10')
  await page.getByRole('button', { name: 'Set scale' }).click()
  await rightClick(page, 300, 300)
  await page.getByRole('menuitem', { name: 'Show real distance' }).click()
  await expect(page.locator('.canvas tspan')).toHaveText('10 km')

  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await page.getByRole('button', { name: 'Range rings', exact: true }).click()
  const rings = (await selection(page).boundingBox())!
  await page.mouse.click(rings.x + rings.width / 2, rings.y + rings.height / 2, { button: 'right' })
  await page.getByRole('menuitem', { name: 'Show real distance' }).click()
  await expect(page.locator('.canvas text').filter({ hasText: 'km' }).nth(1)).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('scale.png') })
})

test('keeps data with an object and can show it', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [500, 320])
  await rightClick(page, 375, 260)
  await page.getByRole('menuitem', { name: 'Object data', exact: true }).click()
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

test('builds a legend from what is on the page', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  for (const name of ['Yagi', 'Loop']) await page.getByRole('button', { name, exact: true }).click()
  for (const at of [0, 1, 4, 7]) await page.locator('.library details').filter({ hasText: 'Coverage and links' }).locator('.tile, button').nth(at).click()
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Add or update legend' }).click()
  await expect(page.locator('.canvas tspan').filter({ hasText: 'Legend' })).toBeVisible()
  await expect(page.locator('.canvas tspan').filter({ hasText: 'Yagi' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('legend.png') })
})
