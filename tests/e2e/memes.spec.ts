import { shapes } from './canvas'
import { expect, test } from './fixtures'

const names = ['No, yes', 'Two buttons', 'Looking back', 'Bigger and bigger ideas', 'Convince me', 'Everything is fine', 'Sudden exit', 'Agreement', 'Is this a…?', 'Expectation, reality', 'They’re the same', 'Top and bottom']

test('has joke templates at the very bottom of the library, with words to change', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  const library = page.getByRole('complementary', { name: 'Library' })
  await expect(library.locator('summary').last()).toHaveText('Templates')
  const tiles = library.locator('details').last().locator('.tile')
  await expect(tiles).toHaveCount(names.length)
  await tiles.last().scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('tiles.png') })

  // Every one of them comes out as a group with words in it.
  for (const [i, name] of names.entries()) {
    await library.getByRole('button', { name, exact: true }).click()
    await expect(page.locator('.selection-box, .selection').first()).toBeVisible()
    await page.keyboard.press('Shift+1')
    await page.keyboard.press('Escape')
    await page.screenshot({ path: testInfo.outputPath(`meme-${i}.png`), clip: { x: 345, y: 50, width: 1095, height: 830 } })
    expect(await shapes(page).count()).toBeGreaterThan(5)
    // Adding one is a single step to undo.
    await page.keyboard.press('Control+z')
    await expect(shapes(page)).toHaveCount(0)
  }

  await library.getByRole('button', { name: 'Two buttons' }).dragTo(page.locator('.canvas'), { targetPosition: { x: 600, y: 420 } })
  const words = page.locator('.canvas').getByText('One option')
  await words.dblclick()
  if ((await page.locator('.canvas textarea, textarea.text-editor').count()) === 0) await words.dblclick()
  await page.keyboard.press('Control+a')
  await page.keyboard.type('Ship it')
  await page.keyboard.press('Escape')
  await expect(page.locator('.canvas').getByText('Ship it')).toBeVisible()
  await expect(words).toHaveCount(0)

  // Searching finds them too.
  await library.getByRole('searchbox').fill('meme fire')
  await expect(library.getByRole('button', { name: 'Everything is fine' })).toBeVisible()
})
