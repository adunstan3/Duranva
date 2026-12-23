import type { Page } from '@playwright/test'
import { at, selection, shapes } from './canvas'
import { expect, test } from './fixtures'

const paste = (page: Page, text: string) =>
  page.evaluate((text) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', text)
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  }, text)

const cell = (page: Page, row: number, column: number) => page.getByLabel(`Row ${row}, column ${column}`, { exact: true })
const words = (page: Page, text: string) => shapes(page).locator('tspan').filter({ hasText: text })

test('is typed in on the canvas', async ({ page }, testInfo) => {
  await page.keyboard.press('g')
  await page.mouse.click(...(await at(page, 520, 180)))
  await expect(cell(page, 1, 1)).toBeFocused()
  await page.keyboard.type('Name')
  await page.keyboard.press('Enter')
  await expect(cell(page, 2, 1)).toBeFocused()
  await page.keyboard.type('Relay Alpha')
  await page.keyboard.press('Tab')
  await expect(cell(page, 2, 2)).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(cell(page, 2, 1)).toHaveValue('Relay Alpha')

  // Clicking another cell moves there.
  const box = (await cell(page, 2, 1).boundingBox())!
  await page.mouse.click(box.x + box.width + 20, box.y - 10)
  await expect(cell(page, 1, 2)).toBeFocused()
  await paste(page, 'Frequency\tPower\tNotes\n225.5 MHz\t50 W\tNorthern relay, on the ridge\n')
  await page.screenshot({ path: testInfo.outputPath('typing.png') })
  await page.keyboard.press('Escape')
  await expect(page.locator('.text-editor')).toHaveCount(0)
  await expect(words(page, '225.5 MHz')).toHaveCount(1)
  await expect(selection(page)).toHaveAttribute('width', '420')

  // All of the typing is undone together.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(words(page, 'Relay Alpha')).toHaveCount(0)
  await expect(shapes(page)).toHaveCount(1)
})

test('pastes a table from a spreadsheet into the middle of the view', async ({ page }, testInfo) => {
  const hint = page.getByText('paste one from Excel')
  await expect(hint).toHaveCount(0)
  await page.getByRole('button', { name: 'Table', exact: true }).click()
  await expect(hint).toBeVisible()
  // The chosen tool still stands out with the mouse over it.
  await expect(page.getByRole('button', { name: 'Table', exact: true })).toHaveCSS('background-color', 'rgb(8, 74, 121)')
  await page.screenshot({ path: testInfo.outputPath('hint.png') })
  await page.locator('.canvas').focus()
  await paste(page, 'Callsign\tBand\nAlpha\tUHF\nBravo\tVHF')
  await expect(shapes(page)).toHaveCount(1)
  await expect(hint).toHaveCount(0)
  const [table, canvas] = [(await selection(page).boundingBox())!, (await page.locator('.canvas').boundingBox())!]
  expect(Math.abs(table.x + table.width / 2 - canvas.x - canvas.width / 2)).toBeLessThan(3)
  expect(Math.abs(table.y + table.height / 2 - canvas.y - canvas.height / 2)).toBeLessThan(3)

  await page.keyboard.press('Enter')
  await expect(cell(page, 1, 1)).toHaveValue('Callsign')

  // A single column has no tabs in it.
  await page.keyboard.press('Escape')
  await page.keyboard.press('g')
  await paste(page, 'One\nTwo')
  await expect(shapes(page)).toHaveCount(2)
  await page.keyboard.press('Enter')
  await expect(cell(page, 1, 1)).toHaveValue('One')
})

test('gets its cells from the size it is drawn, and stretches after that', async ({ page }, testInfo) => {
  const drawing = page.locator('.canvas g[opacity="0.6"] [data-element-id]')
  const tidy = async () => (await drawing.locator('path, line, rect').evaluateAll((all) => all.map((part) => part.getAttribute('d') ?? '').join('')))
  await page.keyboard.press('g')
  await page.mouse.move(...(await at(page, 300, 200)))
  await page.mouse.down()
  await page.mouse.move(...(await at(page, 760, 420)), { steps: 4 })
  const big = await tidy()
  await page.screenshot({ path: testInfo.outputPath('drawing.png') })
  await page.mouse.move(...(await at(page, 530, 275)), { steps: 4 })
  expect(await tidy()).not.toBe(big)
  await page.mouse.up()
  // 230 by 75 holds two rows of two.
  await expect(cell(page, 1, 1)).toBeFocused()
  for (const [row, column] of [[1, 2], [2, 1], [2, 2]] as const) {
    await page.keyboard.press('Tab')
    await expect(cell(page, row, column)).toBeFocused()
  }
  await page.keyboard.type('Last')
  await page.keyboard.press('Escape')

  const corner = (await selection(page).boundingBox())!
  await page.mouse.move(corner.x + corner.width, corner.y + corner.height)
  await page.mouse.down()
  await page.mouse.move(corner.x + corner.width + 300, corner.y + corner.height + 150, { steps: 4 })
  await page.mouse.up()
  await page.keyboard.press('Enter')
  const first = (await cell(page, 1, 1).boundingBox())!
  expect(first.width).toBeGreaterThan(220)
  await page.keyboard.press('Shift+Tab')
  await expect(cell(page, 1, 1)).toBeFocused()
})

test('adds and removes rows and columns from the right-click menu', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Table', exact: true }).click()
  await page.locator('.canvas').focus()
  await paste(page, 'A1\tB1\nA2\tB2')
  const choose = async (text: string, item: string) => {
    await words(page, text).click({ button: 'right' })
    await page.getByRole('menuitem', { name: item, exact: true }).click()
  }
  const contents = async () => {
    await page.keyboard.press('Enter')
    const all: string[] = []
    const field = page.locator('.text-editor')
    for (;;) {
      all.push(`${(await field.getAttribute('aria-label'))!.replace(/\D+/g, ' ').trim()} ${await field.inputValue()}`.trim())
      const before = await field.getAttribute('aria-label')
      await page.keyboard.press('Tab')
      if (/^Row (\d+), column 1$/.test((await field.getAttribute('aria-label'))!) && before!.startsWith(`Row ${rows},`)) break
    }
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Undo' }).click()
    return all
  }
  let rows = 2
  await words(page, 'B2').click({ button: 'right' })
  await page.screenshot({ path: testInfo.outputPath('menu.png') })
  await page.keyboard.press('Escape')

  await choose('B2', 'Add row above')
  rows = 3
  expect(await contents()).toEqual(['1 1 A1', '1 2 B1', '2 1', '2 2', '3 1 A2', '3 2 B2'])
  await choose('A1', 'Add column to the right')
  expect(await contents()).toEqual(['1 1 A1', '1 2', '1 3 B1', '2 1', '2 2', '2 3', '3 1 A2', '3 2', '3 3 B2'])
  await choose('A1', 'Remove column')
  await choose('B1', 'Remove row')
  rows = 2
  expect(await contents()).toEqual(['1 1', '1 2', '2 1', '2 2 B2'])
})
