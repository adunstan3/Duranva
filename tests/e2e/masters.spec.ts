import { showTools } from './canvas'
import { expect, test } from './fixtures'

test('repeats a master on every page, and lets a page opt out', async ({ page }, testInfo) => {
  for (let i = 0; i < 2; i++) {
    await showTools(page)
    await page.getByRole('button', { name: 'Section', exact: true }).click()
    await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  }
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Add master section' }).click()
  const repeated = page.locator('.from-master tspan')
  await expect(repeated).toHaveText(['Section 1', '1 / 2', 'Section 2', '2 / 2'])
  await page.screenshot({ path: testInfo.outputPath('master.png') })

  const section = page.locator('.layer-name', { hasText: 'Section 2' })
  await section.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Stop using the master section' }).click()
  await expect(repeated).toHaveText(['Section 1', '1 / 2'])
  await section.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Use the master section' }).click()
  await expect(repeated).toHaveCount(4)
})
