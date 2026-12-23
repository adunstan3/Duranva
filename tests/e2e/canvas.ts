import type { Locator, Page } from '@playwright/test'
import { expect } from './fixtures'

export type Box = { x: number; y: number; width: number; height: number }

export const shapes = (page: Page) => page.locator('.canvas [data-element-id]')
export const selection = (page: Page) => page.getByTestId('selection-box')
export const layer = (page: Page, name: string) => page.getByRole('complementary', { name: 'Layers' }).locator('.layer-name', { hasText: name })

/** Positions in these tests are relative to the canvas. */
export async function at(page: Page, x: number, y: number): Promise<[number, number]> {
  const canvas = (await page.locator('.canvas').boundingBox())!
  return [canvas.x + x, canvas.y + y]
}

export async function drag(page: Page, from: [number, number], to: [number, number], release = true): Promise<void> {
  await page.mouse.move(...(await at(page, ...from)))
  await page.mouse.down()
  await page.mouse.move(...(await at(page, ...to)), { steps: 5 })
  if (release) await page.mouse.up()
}

/** The tools make room for the details of whatever is selected. */
export async function showTools(page: Page): Promise<void> {
  const back = page.getByRole('button', { name: 'Back to the tools' })
  if (await back.isVisible()) await back.click()
}

export async function draw(page: Page, tool: string, from: [number, number], to: [number, number]): Promise<void> {
  await showTools(page)
  await page.getByRole('button', { name: tool, exact: true }).click()
  if (tool === 'Section') await page.getByRole('button', { name: 'Custom' }).click()
  await drag(page, from, to)
}

/** A shape's box in canvas units, read from the SVG so stroke width doesn't matter. */
export const box = (shape: Locator): Promise<Box> =>
  shape.evaluate((e: SVGGraphicsElement) => {
    const { x, y, width, height } = e.getBBox()
    return { x, y, width, height }
  })

export async function expectBox(shape: Locator, expected: Box): Promise<void> {
  await expect(async () => {
    const actual = await box(shape)
    for (const key of ['x', 'y', 'width', 'height'] as const) expect(actual[key]).toBeCloseTo(expected[key], 1)
  }).toPass({ timeout: 2000 })
}
