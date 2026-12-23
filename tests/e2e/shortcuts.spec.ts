import { draw, shapes } from './canvas'
import { expect, test } from './fixtures'

test('changes, moves and resets keyboard shortcuts', async ({ page }, testInfo) => {
  const open = async () => {
    await page.getByRole('button', { name: 'Help' }).click()
    await page.getByRole('button', { name: 'Keyboard shortcuts', exact: true }).click()
  }
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  const row = (name: string) => dialog.getByRole('button', { name: new RegExp(`^Shortcut for ${name}:`) })
  const canvas = page.locator('.canvas')
  await draw(page, 'Rectangle', [250, 200], [350, 260])

  await open()
  await row('Duplicate').click()
  await expect(row('Duplicate')).toHaveText('Press keys…')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await row('Duplicate').click()
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('status')).toContainText('can’t be used')
  // Save has this one, and mustn't happen while it's being chosen.
  await page.keyboard.press('Control+s')
  await expect(dialog.getByRole('status')).toContainText('“Save”')
  await expect(row('Save')).toHaveText('None')
  await page.screenshot({ path: testInfo.outputPath('shortcuts.png') })
  await dialog.getByRole('button', { name: 'Done' }).click()

  await canvas.press('Control+s')
  await expect(shapes(page)).toHaveCount(2)
  await canvas.press('Control+d')
  await expect(shapes(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'File', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'File' }).getByRole('button', { name: 'Save', exact: true }).locator('kbd')).toHaveCount(0)
  await page.keyboard.press('Escape')

  await open()
  await row('Lock').click()
  await page.keyboard.press('F8')
  await dialog.getByRole('button', { name: 'Done' }).click()
  await canvas.press('F8')
  await expect(page.getByTestId('selection-box')).toHaveClass(/locked/)
  await canvas.press('F8')
  await expect(page.getByTestId('selection-box')).not.toHaveClass(/locked/)

  await open()
  await dialog.getByRole('button', { name: 'Reset all' }).click()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await canvas.press('Control+d')
  await expect(shapes(page)).toHaveCount(3)
})

test('shortcuts set under the older names of commands still work', async ({ page }) => {
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('duranva.preferences') ?? '{}')
    localStorage.setItem('duranva.preferences', JSON.stringify({ ...saved, shortcuts: { 'Version history…': 'F9', 'Map scale…': 'F10', 'Dark mode': 'F8' } }))
  })
  await page.reload()
  await page.getByRole('button', { name: 'New drawing' }).click()
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await page.locator('.canvas').press('F8')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.locator('.canvas').press('F9')
  await expect(page.getByRole('dialog', { name: 'Version history' })).toBeVisible()
})
