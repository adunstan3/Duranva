import { selection, shapes } from './canvas'
import { expect, test } from './fixtures'

const names = ['Gantt chart', 'Flowchart', 'Sequence diagram', 'Class diagram', 'State diagram', 'Database tables', 'System overview', 'Task board', 'Timeline', 'Work breakdown', 'Risk matrix', 'Who does what']

test('has templates for work above the jokes', async ({ page }, testInfo) => {
  test.setTimeout(60_000)
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  const library = page.getByRole('complementary', { name: 'Library' })
  expect((await library.locator('summary').allTextContents()).slice(-2)).toEqual(['Templates', 'Joke templates'])
  const tiles = library.locator('details').filter({ has: page.locator('summary', { hasText: /^Templates$/ }) }).locator('.tile')
  await expect(tiles.locator(':scope > span')).toHaveText(names)
  await tiles.last().scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('tiles.png') })

  for (const [i, name] of names.entries()) {
    await library.getByRole('button', { name, exact: true }).click()
    await expect(shapes(page)).not.toHaveCount(0)
    await expect(page.locator('.selection')).toHaveCount(0)
    await page.keyboard.press('Shift+1')
    await page.screenshot({ path: testInfo.outputPath(`template-${i}.png`), clip: { x: 345, y: 50, width: 1095, height: 830 } })
    await page.keyboard.press('Control+z')
    await expect(shapes(page)).toHaveCount(0)
  }

  // Dragged in, moved as a whole, and with other words.
  await library.getByRole('button', { name: 'Flowchart' }).dragTo(page.locator('.canvas'), { targetPosition: { x: 700, y: 420 } })
  await expect(page.locator('.selection')).toHaveCount(0)
  const step = page.locator('.canvas').getByText('Do something')
  await step.click()
  await expect(selection(page)).toBeVisible()
  expect((await selection(page).boundingBox())!.height).toBeGreaterThan(200)
  await page.keyboard.press('Escape')
  await step.dblclick()
  if ((await page.locator('.canvas textarea, textarea.text-editor').count()) === 0) await step.dblclick()
  await page.keyboard.press('Control+a')
  await page.keyboard.type('Weld the frame')
  await page.keyboard.press('Escape')
  await expect(page.locator('.canvas').getByText('Weld the frame')).toBeVisible()

  // Also from the search for anything.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+k')
  await page.keyboard.type('mermaid sequence')
  await page.keyboard.press('Enter')
  await expect(page.locator('.canvas').getByText('Lifeline').or(page.locator('.canvas').getByText('Open the report')).first()).toBeVisible()
})
