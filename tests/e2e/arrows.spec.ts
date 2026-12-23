import type { Page } from '@playwright/test'
import { at, drag, draw, shapes, showTools } from './canvas'
import { expect, test } from './fixtures'

const arrowLine = (page: Page) => page.locator('.canvas [data-element-id] .hit-area').last()
const path = async (page: Page) => (await arrowLine(page).getAttribute('d'))!

/** The corners of a path, ignoring the rounding of its corners. */
const ends = async (page: Page) => {
  const numbers = (await path(page)).match(/-?[\d.]+/g)!.map(Number)
  return [numbers.slice(0, 2), numbers.slice(-2)].map((p) => p.map(Math.round))
}

async function drawTwo(page: Page): Promise<void> {
  await draw(page, 'Rectangle', [100, 100], [220, 200])
  await draw(page, 'Ellipse', [500, 300], [620, 400])
}

test('sticks to shapes, follows them, and lets go when pulled off', async ({ page }, testInfo) => {
  await drawTwo(page)
  await showTools(page)
  await page.getByRole('button', { name: 'Arrow', exact: true }).click()
  await drag(page, [226, 156], [494, 344], false)
  await expect(page.getByTestId('snap')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('snapping.png') })
  await page.mouse.up()
  await expect(page.getByTestId('snap')).toHaveCount(0)
  await expect.poll(() => ends(page)).toEqual([[220, 150], [500, 350]])

  await page.mouse.click(...(await at(page, 800, 550)))
  await drag(page, [530, 330], [580, 280])
  await expect.poll(() => ends(page)).toEqual([[220, 150], [550, 300]])

  await arrowLine(page).click({ position: { x: 100, y: 45 }, force: true })
  await drag(page, [550, 300], [420, 480])
  await expect.poll(() => ends(page)).toEqual([[220, 150], [420, 480]])
  await page.mouse.click(...(await at(page, 800, 550)))
  await drag(page, [600, 300], [700, 200])
  await expect.poll(() => ends(page)).toEqual([[220, 150], [420, 480]])
})

test('bends where it is dragged, and changes route and heads', async ({ page }, testInfo) => {
  await drawTwo(page)
  await draw(page, 'Arrow', [220, 150], [500, 350])
  await drag(page, [360, 250], [300, 350])
  await expect.poll(() => path(page)).toBe('M220 150L300 350L500 350')

  await page.mouse.dblclick(...(await at(page, 300, 350)))
  await expect.poll(() => path(page)).toBe('M220 150L500 350')

  await page.getByLabel('Route').selectOption('elbow')
  await drag(page, [360, 250], [420, 250])
  await expect.poll(async () => (await path(page)).includes('L420 ')).toBe(true)
  await page.getByLabel('Start', { exact: true }).selectOption('circle')
  await page.keyboard.press('Escape')
  await page.screenshot({ path: testInfo.outputPath('elbow.png') })

  await arrowLine(page).click({ force: true, position: { x: 200, y: 100 } })
  await page.getByLabel('Route').selectOption('curved')
  await expect.poll(async () => (await path(page)).split('L').length).toBeGreaterThan(20)
})

test('labels an arrow and draws a plain line at a straight angle', async ({ page }, testInfo) => {
  await draw(page, 'Arrow', [100, 100], [500, 100])
  await page.mouse.dblclick(...(await at(page, 220, 100)))
  await page.keyboard.type('HF link')
  await page.keyboard.press('Escape')
  await expect(shapes(page).last().locator('text')).toContainText('HF link')

  await page.keyboard.press('Escape')
  await page.keyboard.press('l')
  await page.keyboard.down('Shift')
  await drag(page, [100, 300], [500, 320])
  await page.keyboard.up('Shift')
  const [start, end] = await ends(page)
  expect(end![1]).toBe(start![1])
  await page.screenshot({ path: testInfo.outputPath('label.png') })
})

test('flattens a U-turn by dragging any part of its edge', async ({ page }, testInfo) => {
  await draw(page, 'Arrow', [100, 200], [700, 200])
  await page.getByLabel('Route').selectOption('elbow')
  // Pulling the middle down makes a U.
  await drag(page, [400, 200], [400, 350])
  await expect.poll(() => path(page)).toContain('350')
  await page.screenshot({ path: testInfo.outputPath('u-turn.png') })
  // Grabbed well away from its handle, and let go a little short of straight.
  await drag(page, [250, 350], [250, 204])
  await expect.poll(() => path(page)).toBe('M100 200L700 200')
})
