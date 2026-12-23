import type { Page } from '@playwright/test'
import { draw } from './canvas'
import { expect, test } from './fixtures'

const show = (page: Page) => page.getByRole('dialog', { name: 'Presentation' })
const middleOf = async (page: Page, text: string) => {
  const { x, y, width, height } = (await show(page).getByText(text).boundingBox())!
  return { x: x + width / 2, y: y + height / 2, height }
}
/** The hole in the grey: where the section in focus is on screen. */
const lit = async (page: Page) => {
  const [x, y, width, height] = (await page.getByTestId('around-section').getAttribute('d'))!.split('M')[2]!.match(/-?[\d.]+/g)!.map(Number)
  return { x: x!, y: y!, width: width!, height: height! }
}

async function drawSlides(page: Page): Promise<void> {
  for (const name of ['first', 'second']) {
    await page.getByRole('button', { name: 'Section', exact: true }).click()
    await page.getByRole('button', { name: 'Slide (16:9)' }).click()
    await draw(page, 'Text', [400, 300], [800, 340])
    await page.keyboard.type(`The ${name} slide`)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
  }
  await page.keyboard.press('Shift+1')
}

test('shows only the drawing, to look around in but not change', async ({ page }, testInfo) => {
  await drawSlides(page)
  await page.getByRole('button', { name: 'View', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Presentation mode' }).click()
  const { width, height } = page.viewportSize() ?? (await page.evaluate(() => ({ width: innerWidth, height: innerHeight })))
  expect(await show(page).boundingBox()).toEqual({ x: 0, y: 0, width, height })
  await expect(show(page).locator('.marking-strip')).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED'])
  await expect(show(page).getByRole('button')).toHaveCount(0)
  await expect(show(page).getByText('The first slide')).toBeVisible()
  await expect(show(page).getByText('The second slide')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('whole.png') })

  // Dragging moves the view, and the wheel moves and zooms it.
  const before = await middleOf(page, 'The first slide')
  await page.mouse.move(before.x, before.y)
  await page.mouse.down()
  await page.mouse.move(before.x + 60, before.y + 40, { steps: 3 })
  await page.mouse.up()
  const moved = await middleOf(page, 'The first slide')
  expect(moved.x - before.x).toBeCloseTo(60, 0)
  expect(moved.y - before.y).toBeCloseTo(40, 0)
  await page.mouse.wheel(60, 40)
  await expect.poll(async () => Math.round((await middleOf(page, 'The first slide')).x - before.x)).toBe(0)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -300)
  await page.keyboard.up('Control')
  await expect.poll(async () => (await middleOf(page, 'The first slide')).height / before.height).toBeGreaterThan(1.4)
  await expect(show(page).getByRole('status', { name: 'Zoom' })).toBeVisible()

  // Tool and delete keys must not reach the drawing.
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Delete')
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Escape')
  await expect(show(page)).toHaveCount(0)
  await expect(page.locator('.canvas tspan')).toHaveCount(2)
})

test('focuses on a section when it is double-clicked, and Escape goes back a step', async ({ page }, testInfo) => {
  await drawSlides(page)
  await page.keyboard.press('F5')
  const before = await middleOf(page, 'The second slide')
  await expect(page.getByTestId('around-section')).toHaveCount(0)
  await page.mouse.dblclick(before.x, before.y)
  const area = (await show(page).locator('.canvas-area').boundingBox())!
  // Fills the screen, apart from a small margin, and is in the middle.
  await expect
    .poll(async () => {
      const { x, y, width, height } = await lit(page)
      const fills = Math.max(width / (area.width - 48), height / (area.height - 48))
      const isCentred = Math.abs(x + width / 2 - area.width / 2) < 1 && Math.abs(y + height / 2 - area.height / 2) < 1
      return isCentred && Math.round(fills * 100)
    })
    .toBe(100)
  await expect(show(page).getByText('Press Esc to leave')).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('focus.png') })

  // The arrow keys go from section to section.
  const place = () => middleOf(page, 'The first slide').then(({ x }) => x > 0 && x < area.width)
  await page.keyboard.press('ArrowLeft')
  await expect.poll(place).toBe(true)
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await middleOf(page, 'The second slide')).x).toBeLessThan(area.width)

  await page.keyboard.press('Escape')
  await expect(page.getByTestId('around-section')).toHaveCount(0)
  await expect(show(page)).toBeVisible()
  await expect.poll(async () => Math.round((await middleOf(page, 'The second slide')).x - before.x)).toBe(0)
  await page.keyboard.press('Escape')
  await expect(show(page)).toHaveCount(0)
})

test('a click beside the section in focus leaves it', async ({ page }) => {
  await drawSlides(page)
  await page.keyboard.press('F5')
  const around = page.getByTestId('around-section')
  const before = await middleOf(page, 'The second slide')
  const area = (await show(page).locator('.canvas-area').boundingBox())!
  const isBack = () => expect.poll(async () => Math.round((await middleOf(page, 'The second slide')).x - before.x)).toBe(0)
  const isFocused = () => expect.poll(async () => { const { x, width } = await lit(page); return Math.abs(x + width / 2 - area.width / 2) < 1 }).toBe(true)
  await page.mouse.dblclick(before.x, before.y)
  await isFocused()

  // Clicking the section itself, or dragging from beside it, keeps it in focus.
  await page.mouse.click(area.x + area.width / 2, area.y + area.height / 2)
  await expect(around).toHaveCount(1)
  const edge = [area.x + 8, area.y + area.height / 2] as const
  await page.mouse.move(...edge)
  await page.mouse.down()
  await page.mouse.move(edge[0] + 30, edge[1], { steps: 3 })
  await page.mouse.up()
  await expect(around).toHaveCount(1)
  await page.mouse.click(...edge)
  await expect(around).toHaveCount(0)
  await expect(show(page)).toBeVisible()
  await isBack()

  // The classification above it is beside it too.
  await page.mouse.dblclick(before.x, before.y)
  await isFocused()
  await show(page).locator('.marking-strip').first().click()
  await expect(around).toHaveCount(0)
  await isBack()

  // Double-clicking another section goes straight there.
  await page.mouse.dblclick(before.x, before.y)
  await isFocused()
  await page.keyboard.down('Control')
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2)
  await page.mouse.wheel(0, 900)
  await page.keyboard.up('Control')
  const first = await middleOf(page, 'The first slide')
  await page.mouse.dblclick(first.x, first.y)
  await isFocused()
  await expect.poll(async () => { const { x } = await middleOf(page, 'The first slide'); return x > area.x && x < area.x + area.width }).toBe(true)
  await page.keyboard.press('Escape')
  await isBack()
})
