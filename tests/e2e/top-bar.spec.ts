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
