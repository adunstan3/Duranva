import { shapes } from './canvas'
import { expect, test } from './fixtures'

test('starts new drawings from a saved template', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Add master section' }).click()
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Save as template', exact: true }).click()
  await page.getByLabel('Name', { exact: true }).fill('Briefing')
  await page.keyboard.press('Enter')
  await expect(page.getByText('with your templates')).toBeVisible()
  // A template isn't something to add to a drawing.
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  const own = page.locator('details', { has: page.getByText('My library', { exact: true }) })
  await expect(own).toBeVisible()
  await expect(own.locator('.own-tile')).toHaveCount(0)
  await expect(page.getByRole('complementary', { name: 'Library' }).getByRole('button', { name: 'Briefing' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Your files' }).click()
  await page.screenshot({ path: testInfo.outputPath('home.png') })
  await page.getByRole('button', { name: 'Briefing', exact: true }).click()
  await expect(page.locator('.from-master tspan')).toHaveText(['Section 1', '1 / 1'])
  await expect(shapes(page)).not.toHaveCount(0)
  await expect(page.getByText('Untitled draft')).toBeVisible()

  await page.getByRole('button', { name: 'Your files' }).click()
  await page.getByRole('button', { name: 'Remove template Briefing' }).click()
  await expect(page.getByRole('region', { name: 'Templates' })).toHaveCount(0)
})
