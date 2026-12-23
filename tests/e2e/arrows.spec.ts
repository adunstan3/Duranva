import type { Page } from '@playwright/test'
import { at, drag, draw, layer, shapes } from './canvas'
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

test('moving a box only changes the part of the arrow next to it', async ({ page }, testInfo) => {
  await drawTwo(page)
  await draw(page, 'Arrow', [220, 150], [500, 350])
  // Two bends that make a U once the corners are square.
  await drag(page, [360, 250], [340, 190])
  await drag(page, [420, 270], [400, 120])
  await page.getByLabel('Route').selectOption('elbow')
  await expect.poll(() => path(page)).toContain('Q')
  const corners = async () => (await path(page)).split('L').slice(3)
  const before = await corners()
  expect(before.length).toBeGreaterThan(2)
  await page.screenshot({ path: testInfo.outputPath('before.png') })

  await page.mouse.click(...(await at(page, 800, 550)))
  // Up, which used to shorten the U, then down past its bottom, which used to add a kink.
  let from = 150
  for (const to of [130, 320]) {
    await drag(page, [160, from], [160, to])
    await expect.poll(async () => Math.abs((await ends(page))[0]![1]! - to)).toBeLessThan(8)
    expect(await corners()).toEqual(before)
    await page.screenshot({ path: testInfo.outputPath(`to-${to}.png`) })
    from = to
  }
})

test('snaps straight when a shape or an arrow end is nearly level', async ({ page }, testInfo) => {
  await drawTwo(page)
  await draw(page, 'Arrow', [220, 150], [500, 350])
  await page.getByLabel('Route').selectOption('elbow')
  await expect.poll(() => path(page)).toContain('Q')
  await page.mouse.click(...(await at(page, 800, 550)))

  // 7 away from level. Nothing else is close enough to line up with.
  await drag(page, [560, 370], [560, 177], false)
  await expect.poll(() => path(page)).toBe('M220 150L500 150')
  await page.screenshot({ path: testInfo.outputPath('straight.png') })
  await page.mouse.up()
  await expect.poll(() => path(page)).toBe('M220 150L500 150')

  // Dragged off into the open, the end lands level too, unless Ctrl is held.
  await arrowLine(page).click({ force: true, position: { x: 60, y: 8 } })
  await drag(page, [500, 150], [400, 156])
  await expect.poll(() => path(page)).toBe('M220 150L400 150')
  await page.keyboard.down('Control')
  await drag(page, [400, 150], [420, 157])
  await page.keyboard.up('Control')
  await expect.poll(async () => (await ends(page))[1]).toEqual([420, 157])
})

test('the arrow menus show what each choice looks like', async ({ page }, testInfo) => {
  await draw(page, 'Arrow', [220, 150], [500, 350])
  for (const [name, count] of [['Link type', 5], ['Start', 5], ['Route', 3], ['End', 5]] as const) {
    const menu = page.getByLabel(name, { exact: true })
    await expect(menu.locator('option svg')).toHaveCount(count)
    await menu.click()
    await page.waitForTimeout(150)
    await page.screenshot({ path: testInfo.outputPath(`${name}.png`), clip: { x: 0, y: 0, width: 1100, height: 320 } })
    await page.keyboard.press('Escape')
  }
  // By mouse and by keyboard, and the menu shows what was chosen.
  const link = page.getByLabel('Link type')
  await link.click()
  await link.getByRole('option', { name: 'Radar beam line' }).click()
  await expect(link).toHaveValue('radar')
  await expect(link.locator('button')).toHaveText('Radar beam line')
  const start = page.getByLabel('Start', { exact: true })
  await start.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(start).toHaveValue('triangle')
  await expect(page.locator('.canvas [data-element-id]')).toHaveCount(1)
})

test('a shape becomes another one, with its words and arrows', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [300, 200], [420, 320])
  await page.keyboard.press('Enter')
  await page.keyboard.type('Radar')
  await page.keyboard.press('Escape')
  await draw(page, 'Rectangle', [600, 400], [720, 460])
  await page.getByRole('button', { name: 'Arrow', exact: true }).click()
  // To the corner, which a circle doesn't have.
  await drag(page, [660, 400], [421, 321])
  await expect.poll(async () => (await ends(page))[1]).toEqual([420, 320])

  await page.mouse.click(...(await at(page, 320, 220)))
  const first = shapes(page).first()
  const shape = page.getByLabel('Shape', { exact: true })
  await expect(shape).toHaveValue('rectangle')
  await shape.selectOption('ellipse')
  await expect(first.locator('ellipse')).toHaveAttribute('fill', '#C1D2DE')
  await expect(first.locator('tspan')).toHaveText('Radar')
  await expect(layer(page, 'Ellipse 1')).toBeVisible()
  await expect(layer(page, 'Rectangle 1')).toHaveCount(0)
  // The arrow moves to the edge of the circle, 60 from its middle.
  const reach = async () => {
    const [x, y] = (await ends(page))[1]!
    return Math.hypot(x! - 360, y! - 260)
  }
  await expect.poll(async () => Math.abs((await reach()) - 60)).toBeLessThan(2)
  await page.screenshot({ path: testInfo.outputPath('circle.png') })

  await page.keyboard.press('Control+z')
  await expect(shape).toHaveValue('rectangle')
  await expect(first.locator('rect')).toHaveCount(1)
  await expect.poll(async () => (await ends(page))[1]).toEqual([420, 320])

  // Several at once. The polygon has sides to change, and an arrow has no shape to choose.
  await page.mouse.click(...(await at(page, 320, 220)))
  await page.keyboard.down('Shift')
  await page.mouse.click(...(await at(page, 620, 440)))
  await page.keyboard.up('Shift')
  await shape.selectOption('polygon')
  await expect(layer(page, 'Polygon 1')).toBeVisible()
  await expect(layer(page, 'Polygon 2')).toBeVisible()
  await expect(page.getByLabel('Sides', { exact: true })).toHaveValue('6')
  await layer(page, 'Arrow 1').click()
  await expect(page.getByLabel('Route', { exact: true })).toBeVisible()
  await expect(shape).toHaveCount(0)
})
