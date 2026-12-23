import { showTools } from './canvas'
import { expect, test } from './fixtures'

test('repeats a master on every page, and lets a page opt out', async ({ page }, testInfo) => {
  for (let i = 0; i < 2; i++) {
    await showTools(page)
    await page.getByRole('button', { name: 'Page', exact: true }).click()
    await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  }
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Add master page' }).click()
  const repeated = page.locator('.from-master tspan')
  await expect(repeated).toHaveText(['Slide 1', '1 / 2', 'Slide 2', '2 / 2'])
  await page.getByRole('tab', { name: 'Details' }).click()
  await page.screenshot({ path: testInfo.outputPath('master.png') })

  await page.getByRole('tab', { name: 'Layers' }).click()
  await page.locator('.layer-name', { hasText: 'Slide 2' }).click()
  await page.getByRole('tab', { name: 'Details' }).click()
  await page.getByLabel('This page uses').selectOption('No master')
  await expect(repeated).toHaveText(['Slide 1', '1 / 2'])
})
