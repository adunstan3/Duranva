import { expect, test } from './fixtures'

test('the side panel starts as a strip of buttons, and opens and closes', async ({ page }, testInfo) => {
  const width = async () => (await page.locator('.canvas').boundingBox())!.width
  const panel = page.locator('.side-panel')
  await page.reload()
  await page.getByRole('button', { name: 'New drawing' }).click()
  await expect(page.getByRole('tab')).toHaveText(['Layers', 'Library', 'Details'])
  await expect(panel).toHaveCount(0)
  const roomy = await width()
  await page.screenshot({ path: testInfo.outputPath('collapsed.png') })

  await page.getByRole('tab', { name: 'Library' }).click()
  await expect(page.getByRole('complementary', { name: 'Library' })).toBeVisible()
  expect(await width()).toBeLessThan(roomy)
  await page.screenshot({ path: testInfo.outputPath('open.png') })
  await page.getByRole('button', { name: 'Collapse the side panel' }).click()
  await expect(panel).toHaveCount(0)
  expect(await width()).toBe(roomy)

  // The button of an open panel closes it as well.
  await page.getByRole('tab', { name: 'Details' }).click()
  await expect(panel).toBeVisible()
  await page.getByRole('tab', { name: 'Details' }).click()
  await expect(panel).toHaveCount(0)
})
