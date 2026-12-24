import type { Page } from '@playwright/test'
import { at, draw, shapes } from './canvas'
import { expect, test } from './fixtures'

const lit = (page: Page) => page.locator('.canvas [data-testid=around-section]')
const reel = (page: Page) => page.getByRole('navigation', { name: 'Sections' })
const current = (page: Page) => reel(page).locator('[aria-current]')
const zoom = (page: Page) => page.locator('.canvas > g').first().evaluate((g) => (g as SVGGElement).getCTM()!.a)
const view = (page: Page) => page.locator('.canvas > g').first().getAttribute('transform')
/** Waits until the view has stopped moving. */
async function settle(page: Page) {
  let last = ''
  await expect.poll(async () => {
    const now = (await view(page))!
    const isStill = now === last
    last = now
    return isStill
  }, { intervals: [150] }).toBe(true)
  return last
}

async function addSlides(page: Page, count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    await page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Section', exact: true }).click()
    await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  }
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Shift+1')
}
const middleOf = async (page: Page, index: number) => {
  const { x, y, width, height } = (await page.locator('.canvas [data-element-id]').nth(index).boundingBox())!
  return [x + width / 2, y + height / 2] as const
}

test('double-clicking a section focuses on it, and Ctrl with the arrow keys hops between sections', async ({ page }, testInfo) => {
  await addSlides(page, 3)
  const before = await settle(page)
  const small = await zoom(page)
  await page.mouse.dblclick(...(await middleOf(page, 1)))
  await expect(lit(page)).toHaveCount(1)
  await expect(reel(page).getByRole('button')).toHaveCount(3)
  await settle(page)
  expect(await zoom(page)).toBeGreaterThan(small)
  // All of it is in view, clear of the row of previews.
  const [section, row] = [(await shapes(page).nth(1).boundingBox())!, (await reel(page).boundingBox())!]
  expect(section.y + section.height).toBeLessThanOrEqual(row.y)
  await page.screenshot({ path: testInfo.outputPath('focus.png') })

  const names = await reel(page).getByRole('button').allTextContents()
  await expect(current(page)).toContainText('2')
  await page.keyboard.press('Control+ArrowRight')
  await expect(reel(page).getByRole('button').nth(2)).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Control+ArrowRight')
  await expect(reel(page).getByRole('button').nth(2)).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Control+ArrowLeft')
  await page.keyboard.press('Control+ArrowUp')
  await expect(reel(page).getByRole('button').nth(0)).toHaveAttribute('aria-current', 'true')
  expect(names).toHaveLength(3)

  // A click on a preview goes there, and what's drawn shows up in it.
  await reel(page).getByRole('button').nth(1).click()
  await expect(reel(page).getByRole('button').nth(1)).toHaveAttribute('aria-current', 'true')
  await settle(page)
  await draw(page, 'Rectangle', [600, 300], [700, 380])
  await expect(lit(page)).toHaveCount(1)
  await expect(reel(page).getByRole('button').nth(1).locator('[data-element-id]')).toHaveCount(2)

  // Escape first lets go of the shape, then goes back to where the view was.
  await page.keyboard.press('Escape')
  await expect(lit(page)).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(lit(page)).toHaveCount(0)
  await expect(reel(page)).toHaveCount(0)
  await expect.poll(() => view(page)).toBe(before)
})

test('panning, zooming out or clicking beside the section ends the focus', async ({ page }) => {
  await addSlides(page, 2)
  const before = await settle(page)
  const focus = async () => {
    await page.keyboard.press('Shift+1')
    await settle(page)
    await page.mouse.dblclick(...(await middleOf(page, 0)))
    await expect(lit(page)).toHaveCount(1)
    await settle(page)
  }
  await focus()
  await page.mouse.wheel(40, 0)
  await expect(lit(page)).toHaveCount(0)

  // Zooming in is still about the same section.
  await focus()
  await page.keyboard.press('Control+=')
  await expect(lit(page)).toHaveCount(1)
  await page.keyboard.press('Control+-')
  await expect(lit(page)).toHaveCount(0)

  // A click in the section stays, and one beside it goes back.
  await focus()
  await page.mouse.click(...(await middleOf(page, 0)))
  await expect(lit(page)).toHaveCount(1)
  await page.mouse.click(...(await at(page, 8, 300)))
  await expect(lit(page)).toHaveCount(0)
  await expect.poll(() => view(page)).toBe(before)
})

test('a row that is too long scrolls with arrows, the wheel and two fingers', async ({ page }, testInfo) => {
  await addSlides(page, 16)
  await settle(page)
  await page.mouse.dblclick(...(await middleOf(page, 0)))
  const list = reel(page).locator('.reel-list')
  const scrolled = () => list.evaluate((e) => e.scrollLeft)
  await expect(reel(page).getByRole('button', { name: 'Earlier sections' })).toHaveCount(0)
  await reel(page).getByRole('button', { name: 'Later sections' }).click()
  await expect.poll(scrolled).toBeGreaterThan(300)
  await expect(reel(page).getByRole('button', { name: 'Earlier sections' })).toBeVisible()
  await settle(page)
  await page.screenshot({ path: testInfo.outputPath('reel.png') })
  await list.hover()
  await page.mouse.wheel(-3000, 0)
  await expect.poll(scrolled).toBe(0)
  await page.mouse.wheel(0, 200)
  await expect.poll(scrolled).toBeGreaterThan(100)
  await expect(lit(page)).toHaveCount(1)
  // Hopping past what's shown brings it along.
  for (let i = 0; i < 15; i++) await page.keyboard.press('Control+ArrowRight')
  await expect(reel(page).getByRole('button', { name: 'Later sections' })).toHaveCount(0)
  await expect(current(page)).toBeInViewport()
})
