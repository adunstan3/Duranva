import { at, draw, selection } from './canvas'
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
  const cross = (await page.getByRole('dialog', { name: 'Find and replace' }).getByRole('button', { name: 'Close' }).locator('svg').boundingBox())!
  expect(cross.width).toBeGreaterThanOrEqual(20)

  await panel.getByLabel('Replace with').fill('Node')
  await panel.getByRole('button', { name: 'Replace', exact: true }).click()
  await expect(panel.getByRole('status')).toHaveText('1 of 1')
  await panel.getByRole('button', { name: 'Replace all' }).click()
  await expect(page.locator('.canvas').getByText('Node')).toHaveCount(2)
  await expect(panel.getByRole('status')).toHaveText('No matches')

  await panel.getByLabel('Find', { exact: true }).press('Escape')
  await expect(panel).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.canvas').getByText('Node')).toHaveCount(1)
})

test('marks what it finds, and goes to the title of a section', async ({ page }, testInfo) => {
  await draw(page, 'Section', [100, 250], [500, 450])
  await page.keyboard.press('Escape')
  await draw(page, 'Rectangle', [560, 260], [760, 340])
  await page.keyboard.press('Enter')
  await page.keyboard.type('section or section')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+f')
  const panel = page.getByRole('dialog', { name: 'Find and replace' })
  const status = panel.getByRole('status')
  await page.keyboard.type('section')
  const marks = page.locator('.canvas .found')
  const current = page.locator('.canvas .found.current')
  await expect(status).toHaveText('3 matches')
  await expect(marks).toHaveCount(3)
  await expect(current).toHaveCount(0)

  // The title of the section comes first. The mark is on its letters.
  await page.keyboard.press('Enter')
  await expect(status).toHaveText('1 of 3')
  const title = page.locator('[data-section-label]')
  const [mark, letters] = [(await current.boundingBox())!, (await title.boundingBox())!]
  expect(Math.abs(mark.x - letters.x)).toBeLessThan(3)
  expect(mark.width).toBeLessThan(letters.width)
  expect(mark.width).toBeGreaterThan(letters.width * 0.6)
  expect(mark.y).toBeLessThan(letters.y + letters.height)
  expect(mark.y + mark.height).toBeGreaterThan(letters.y)
  await page.screenshot({ path: testInfo.outputPath('title.png') })

  // Each match in an object gets its turn.
  await page.keyboard.press('Enter')
  await expect(status).toHaveText('2 of 3')
  const first = (await current.boundingBox())!
  await page.screenshot({ path: testInfo.outputPath('text.png') })
  await page.keyboard.press('Enter')
  await expect(status).toHaveText('3 of 3')
  expect((await current.boundingBox())!.x).toBeGreaterThan(first.x + first.width)

  // Only the marked one is replaced, and then it's on to the next.
  await panel.getByLabel('Replace with').fill('page')
  await panel.getByRole('button', { name: 'Replace', exact: true }).click()
  await expect(page.locator('.canvas tspan').first()).toHaveText('section or page')
  await expect(status).toHaveText('1 of 2')

  // A title that's out of sight is brought back into view.
  await page.mouse.move(...(await at(page, 300, 400)))
  await page.mouse.wheel(0, 3000)
  await expect(title).not.toBeInViewport()
  await panel.getByRole('button', { name: 'Next' }).click()
  await panel.getByRole('button', { name: 'Next' }).click()
  await expect(status).toHaveText('1 of 2')
  await expect(title).toBeInViewport()
  const pill = (await page.locator('.properties').boundingBox())!
  expect((await current.boundingBox())!.y).toBeGreaterThan(pill.y + pill.height)

  await panel.getByRole('button', { name: 'Close' }).click()
  await expect(marks).toHaveCount(0)
})
