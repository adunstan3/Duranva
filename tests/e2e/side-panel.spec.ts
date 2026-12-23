import { expect, test } from './fixtures'

test('the side panel opens and closes from the top bar', async ({ page }, testInfo) => {
  const width = async () => (await page.locator('.canvas').boundingBox())!.width
  const panel = page.locator('.side-panel')
  await page.reload()
  await page.getByRole('button', { name: 'New drawing' }).click()
  await expect(page.getByRole('tab')).toHaveCount(0)
  await expect(panel).toHaveCount(0)
  const roomy = await width()
  await page.screenshot({ path: testInfo.outputPath('collapsed.png') })

  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await expect(page.getByRole('complementary', { name: 'Library' })).toBeVisible()
  expect(await width()).toBeLessThan(roomy)
  await page.screenshot({ path: testInfo.outputPath('open.png') })
  await page.getByRole('button', { name: 'Close library' }).click()
  await expect(panel).toHaveCount(0)
  expect(await width()).toBe(roomy)

  // The button of an open panel closes it as well.
  await page.getByRole('button', { name: 'Layers', exact: true }).click()
  await expect(page.getByRole('complementary', { name: 'Layers' })).toBeVisible()
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await expect(page.getByRole('complementary')).toHaveCount(1)
  await page.getByRole('button', { name: 'Layers', exact: true }).click()
  await page.getByRole('button', { name: 'Layers', exact: true }).click()
  await expect(panel).toHaveCount(0)
})
