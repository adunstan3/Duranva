import { draw, shapes } from './canvas'
import { expect, test } from './fixtures'

test('changes, moves and resets keyboard shortcuts', async ({ page }, testInfo) => {
  const open = async () => {
    await page.getByRole('button', { name: 'Tools', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Keyboard shortcuts…' }).click()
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
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveAttribute('title', 'Save')

  await open()
  await row('Lock').click()
  await page.keyboard.press('F7')
  await dialog.getByRole('button', { name: 'Done' }).click()
  await canvas.press('F7')
  await expect(page.getByTestId('selection-box')).toHaveClass(/locked/)
  await canvas.press('F7')
  await expect(page.getByTestId('selection-box')).not.toHaveClass(/locked/)

  await open()
  await dialog.getByRole('button', { name: 'Reset all' }).click()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await canvas.press('Control+d')
  await expect(shapes(page)).toHaveCount(3)
})
