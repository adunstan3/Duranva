import { expect, test } from './fixtures'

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
