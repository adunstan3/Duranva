import { draw, selection } from './canvas'
import { expect, test } from './fixtures'

test('finds and replaces words across the drawing', async ({ page }, testInfo) => {
  for (const [x, text] of [[250, 'Relay Alpha'], [450, 'Relay Bravo']] as const) {
    await draw(page, 'Rectangle', [x, 250], [x + 120, 320])
    await page.keyboard.press('Enter')
    await page.keyboard.type(text)
    await page.keyboard.press('Escape')
  }
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+f')
  const panel = page.getByRole('dialog', { name: 'Find and replace' })
  await page.keyboard.type('relay')
  await expect(panel.getByRole('status')).toHaveText('2 matches')
  await page.keyboard.press('Enter')
  await expect(selection(page)).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('find.png') })

  await panel.getByLabel('Replace with').fill('Node')
  await panel.getByRole('button', { name: 'Replace', exact: true }).click()
  await expect(panel.getByRole('status')).toHaveText('1 match')
  await panel.getByRole('button', { name: 'Replace all' }).click()
  await expect(page.locator('.canvas').getByText('Node')).toHaveCount(2)
  await expect(panel.getByRole('status')).toHaveText('No matches')

  await panel.getByLabel('Find', { exact: true }).press('Escape')
  await expect(panel).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.canvas').getByText('Node')).toHaveCount(1)
})
