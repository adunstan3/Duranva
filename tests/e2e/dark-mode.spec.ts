import { draw } from './canvas'
import { expect, firstPage, kill, test } from './fixtures'

test('dark mode is remembered and leaves the drawing as it is', async ({ app, page, launch }, testInfo) => {
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  await draw(page, 'Rectangle', [300, 200], [500, 300])
  const drawing = () => page.locator('.canvas > g').first().innerHTML()
  const before = await drawing()
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Dark mode' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await drawing()).toBe(before)
  await page.screenshot({ path: testInfo.outputPath('dark.png') })
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.screenshot({ path: testInfo.outputPath('library.png') })
  await page.keyboard.press('Escape')
  await page.locator('.canvas').press('Control+e')
  await page.screenshot({ path: testInfo.outputPath('export.png') })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Your files' }).click()
  await page.getByRole('button', { name: 'New drawing' }).waitFor()
  await page.screenshot({ path: testInfo.outputPath('home.png') })

  // Settings reach the disk a moment later, so close normally rather than as a crash would.
  await page.waitForTimeout(500)
  await kill(app)
  const again = await firstPage(await launch())
  await expect(again.locator('html')).toHaveAttribute('data-theme', 'dark')
})
