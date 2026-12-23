import { version } from '../../package.json'
import { expect, test } from './fixtures'

test('opens the branded workspace', async ({ page }, testInfo) => {
  await expect(page).toHaveTitle('Duranva')
  const logo = page.getByRole('img', { name: 'Duranva' })
  await expect(logo).toBeVisible()
  expect(await logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await expect(page.getByRole('banner')).toHaveCSS('background-color', 'rgb(5, 33, 54)')
  await expect(page.getByRole('complementary', { name: 'Layers' })).toBeVisible()
  await expect(page.getByRole('main', { name: 'Canvas' })).toBeVisible()
  expect(await page.evaluate(() => document.fonts.check("500 14px 'Raleway'"))).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('workspace.png') })
})

test('shows the version supplied by the desktop side', async ({ page }) => {
  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'Version and updates' }).click()
  await expect(page.getByText(`Duranva ${version}`)).toBeVisible()
})

test('keeps Node out of the page', async ({ page }) => {
  expect(await page.evaluate(() => 'require' in window || 'process' in window)).toBe(false)
})

test('never shows a window during tests', async ({ app, page }) => {
  await expect(page.getByRole('banner')).toBeVisible()
  const visible = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.isVisible()))
  expect(visible).toEqual([false])
})
