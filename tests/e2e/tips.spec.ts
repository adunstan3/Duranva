import { expect, test } from './fixtures'

test.use({ startAtHome: true })

test('shows another tip every time the home screen opens', async ({ page }, testInfo) => {
  const tip = page.getByRole('complementary', { name: 'Tip' })
  await expect(tip).toContainText('Add or update legend')
  await page.screenshot({ path: testInfo.outputPath('tip.png') })
  // After a restart.
  await page.reload()
  await expect(tip).toContainText('Gantt charts')
  // Coming back from a drawing.
  await page.getByRole('button', { name: 'New drawing' }).click()
  await expect(tip).toHaveCount(0)
  await page.getByRole('button', { name: 'Your files' }).click()
  await expect(tip).toContainText('TikZ')
  await tip.getByRole('button', { name: 'Next tip' }).click()
  await expect(tip).toContainText('Press Ctrl+K')
  await page.reload()
  await expect(tip).toContainText('Double-click a section')
  // Out of the way while searching.
  await page.getByRole('searchbox').fill('radar')
  await expect(tip).toHaveCount(0)
})
