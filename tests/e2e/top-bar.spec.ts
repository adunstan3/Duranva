import { expect, test } from './fixtures'

test('every button in the top bar reacts to the mouse', async ({ page }, testInfo) => {
  const colour = (name: string) =>
    page.getByRole('button', { name, exact: true }).evaluate((button) => getComputedStyle(button).backgroundColor)
  for (const name of ['Files', 'Tools', 'Record']) {
    const before = await colour(name)
    await page.getByRole('button', { name, exact: true }).hover()
    await expect.poll(() => colour(name)).not.toBe(before)
  }
  await page.waitForTimeout(200)
  await page.screenshot({ path: testInfo.outputPath('hover.png'), clip: { x: 1040, y: 0, width: 400, height: 60 } })

  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  const item = page.getByRole('menuitem', { name: 'Dark mode' })
  const background = () => item.evaluate((button) => getComputedStyle(button).backgroundColor)
  const before = await background()
  await item.hover()
  await expect.poll(background).not.toBe(before)
})

test('the top bar is the title bar', async ({ app, page }, testInfo) => {
  const region = (selector: string) =>
    page.locator(selector).first().evaluate((element) => getComputedStyle(element).getPropertyValue('-webkit-app-region'))
  expect(await region('.top-bar')).toBe('drag')
  expect(await region('.record')).toBe('no-drag')

  // Windows draws the window buttons, so they have to follow the colours of the bar.
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]!
    window.setTitleBarOverlay = (options) => window.setTitle(JSON.stringify(options))
  })
  const colours = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getTitle())
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Dark mode' }).click()
  await expect.poll(colours).toBe(JSON.stringify({ color: '#03141F', symbolColor: '#FFFFFF', height: 52 }))

  // Everything still fits at the smallest size, clear of the window buttons.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1000, 600))
  await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThanOrEqual(1000)
  await page.screenshot({ path: testInfo.outputPath('small.png') })
  const box = (await page.locator('.updates > button').boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(1000 - 138)
})
