import { draw } from './canvas'
import { expect, test } from './fixtures'

test('checks spelling offline, with a dictionary of your own', async ({ page }, testInfo) => {
  for (const [x, text] of [[250, 'Radio anntenna'], [450, 'KRAKEN anntenna'], [650, 'SATCOM quikc']] as const) {
    await draw(page, 'Rectangle', [x, 250], [x + 150, 320])
    await page.keyboard.press('Enter')
    await page.keyboard.type(text)
    await page.keyboard.press('Escape')
  }
  const canvas = page.locator('.canvas')
  await canvas.press('F7')
  const panel = page.getByRole('dialog', { name: 'Spelling' })
  await expect(panel.getByRole('status')).toHaveText('3 to check')
  await expect(panel.getByText('in 2 objects')).toBeVisible()
  await expect(panel.getByRole('group', { name: 'Suggestions' }).getByRole('button', { name: 'antenna', exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('spelling.png') })
  await panel.getByLabel('Change to').fill('antenna')
  await panel.getByRole('button', { name: 'Change', exact: true }).click()
  await expect(canvas.getByText('anntenna')).toHaveCount(0)

  await expect(panel.locator('strong')).toHaveText('KRAKEN')
  await panel.getByRole('button', { name: 'Add to dictionary' }).click()
  await expect(panel.locator('strong')).toHaveText('quikc')
  await panel.getByRole('button', { name: 'Skip' }).click()
  await expect(panel.getByRole('status')).toHaveText('No spelling mistakes found')
  await panel.getByText('My dictionary (1)').click()
  await expect(panel.getByRole('textbox', { name: 'My dictionary' })).toHaveValue('KRAKEN')
  await panel.getByRole('textbox', { name: 'My dictionary' }).fill('')
  await panel.getByRole('button', { name: 'Close' }).click()

  // The word was taken out of the dictionary, and skipping only lasts until the panel closes.
  await canvas.press('F7')
  await expect(panel.getByRole('status')).toHaveText('2 to check')
})
