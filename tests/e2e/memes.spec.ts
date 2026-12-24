import { shapes } from './canvas'
import { expect, test } from './fixtures'

const names = ['Asking once again', 'Wall of clues', 'Oh no! Anyway…', 'Wait, what?', 'One of these three', 'Sudden exit', 'Is this a…?', 'No, yes', 'Two buttons', 'Looking back', 'Bigger and bigger ideas', 'Convince me', 'Everything is fine', 'Agreement', 'They’re the same', 'Small start, big end', 'Below the surface', 'It always was', 'Still waiting', 'Trade offer', 'Three opinions', 'Held back', 'Who is next?', 'Panic, calm, panic', 'Shouting at the cat', 'Sign on the window', 'The argument', 'Good news, bad news', 'Awake at night', 'Into the hedge', 'Take my money', 'The fancier version', 'Doing the maths', 'The blink', 'More and more excited', 'Two sides of the bus', 'If I had one', 'Quiz question', 'They’re everywhere', 'Trying to explain', 'It’s free', 'Cheerful, then gloomy', 'Waiting for my chance']

test('has joke templates at the very bottom of the library, with words to change', async ({ page }, testInfo) => {
  // There are many of them.
  test.setTimeout(120_000)
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  const library = page.getByRole('complementary', { name: 'Library' })
  await expect(library.locator('summary').last()).toHaveText('Joke templates')
  const tiles = library.locator('details').last().locator('.tile')
  // All of them, in this order.
  await expect(tiles).toHaveText(names)
  await tiles.last().scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('tiles.png') })

  // Every one of them comes out as a group with words in it.
  for (const [i, name] of names.entries()) {
    await library.getByRole('button', { name, exact: true }).click()
    // It appears without being selected.
    await expect(shapes(page)).not.toHaveCount(0)
    await expect(page.locator('.selection')).toHaveCount(0)
    await page.keyboard.press('Shift+1')
    await page.keyboard.press('Escape')
    await page.screenshot({ path: testInfo.outputPath(`meme-${i}.png`), clip: { x: 345, y: 50, width: 1095, height: 830 } })
    expect(await shapes(page).count()).toBeGreaterThan(5)
    // Adding one is a single step to undo.
    await page.keyboard.press('Control+z')
    await expect(shapes(page)).toHaveCount(0)
  }

  await library.getByRole('button', { name: 'Two buttons' }).dragTo(page.locator('.canvas'), { targetPosition: { x: 600, y: 420 } })
  await expect(shapes(page)).not.toHaveCount(0)
  await expect(page.locator('.selection')).toHaveCount(0)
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
