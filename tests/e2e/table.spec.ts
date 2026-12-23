import { at, selection, shapes } from './canvas'
import { expect, test } from './fixtures'

test('makes a table by typing and by pasting from a spreadsheet', async ({ page }, testInfo) => {
  const paste = (text: string) =>
    page.evaluate((text) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', text)
      document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
    }, text)

  await page.keyboard.press('g')
  await page.mouse.click(...(await at(page, 520, 180)))
  const dialog = page.getByRole('dialog', { name: 'Table' })
  await page.keyboard.type('Name')
  await page.keyboard.press('Enter')
  await expect(dialog.getByLabel('Row 2, column 1', { exact: true })).toBeFocused()
  await page.keyboard.type('Relay Alpha')
  await dialog.getByLabel('Row 1, column 2', { exact: true }).focus()
  await paste('Frequency\tPower\tNotes\n225.5 MHz\t50 W\tNorthern relay, on the ridge above the river\n')
  await expect(dialog.getByLabel('Row 2, column 4', { exact: true })).toHaveValue(/ridge/)
  await page.screenshot({ path: testInfo.outputPath('dialog.png') })
  await dialog.getByRole('button', { name: 'Remove row 3' }).click()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(shapes(page).locator('tspan').filter({ hasText: '225.5 MHz' })).toHaveCount(1)
  await expect(selection(page)).toHaveAttribute('width', '420')

  // Cells pasted on the canvas make a table of their own.
  await page.keyboard.press('Escape')
  await page.locator('.canvas').focus()
  await paste('Callsign\tBand\nAlpha\tUHF\nBravo\tVHF')
  await expect(shapes(page)).toHaveCount(2)
  await page.screenshot({ path: testInfo.outputPath('table.png') })

  await selection(page).waitFor()
  await page.keyboard.press('Enter')
  await expect(dialog.getByLabel('Row 3, column 1', { exact: true })).toHaveValue('Bravo')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})
