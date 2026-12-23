import { draw, shapes } from './canvas'
import { expect, test } from './fixtures'

test('shows and hides a named set of objects', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await draw(page, 'Ellipse', [400, 200], [500, 260])
  await page.getByRole('button', { name: 'New set from selection' }).click()
  await page.getByLabel('Set name').fill('Threat')
  await page.getByLabel('Set name').press('Enter')
  await page.screenshot({ path: testInfo.outputPath('sets.png') })
  await page.getByRole('button', { name: 'Hide set Threat' }).click()
  await expect(shapes(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Show set Threat' }).click()
  await expect(shapes(page)).toHaveCount(2)
})

test('the sets stay in view below many layers, with as much room as they are given', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  for (let i = 0; i < 30; i++) await page.keyboard.press('Control+d')
  await expect(shapes(page)).toHaveCount(31)
  const sets = page.getByRole('region', { name: 'Layer sets' })
  const list = page.locator('.layer-list')
  const add = page.getByRole('button', { name: /^New set/ })
  const edge = page.getByRole('separator', { name: 'Height of the layer sets' })
  const box = async () => (await sets.boundingBox())!
  await expect(add).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: testInfo.outputPath('pinned.png') })
  await list.evaluate((e) => e.scrollTo(0, e.scrollHeight))
  await expect(page.getByRole('button', { name: 'Rectangle 1', exact: true })).toBeInViewport()
  await expect(add).toBeInViewport({ ratio: 1 })

  const pull = async (by: number) => {
    const { x, y, width, height } = (await edge.boundingBox())!
    await page.mouse.move(x + width / 2, y + height / 2)
    await page.mouse.down()
    await page.mouse.move(x + width / 2, y + height / 2 + by, { steps: 4 })
    await page.mouse.up()
  }
  const before = await box()
  await pull(-150)
  const taller = await box()
  expect(taller.height).toBeCloseTo(before.height + 150, -1)
  expect(taller.y + taller.height).toBeCloseTo(before.y + before.height, 0)
  await page.screenshot({ path: testInfo.outputPath('taller.png') })

  // Both parts always keep some room.
  await pull(-2000)
  expect((await list.boundingBox())!.height).toBeGreaterThan(100)
  await pull(2000)
  expect((await box()).height).toBeGreaterThan(80)
  await edge.press('ArrowUp')
  const chosen = (await box()).height

  // More sets than fit scroll by themselves, and the height is remembered.
  for (let i = 0; i < 6; i++) await add.click()
  expect((await box()).height).toBe(chosen)
  await page.reload()
  await page.getByRole('button', { name: 'New drawing' }).click()
  if (!(await sets.isVisible())) await page.getByRole('button', { name: 'Layers', exact: true }).click()
  expect((await box()).height).toBe(chosen)
  await edge.dblclick()
  await expect.poll(async () => (await box()).height).toBeGreaterThan(chosen)
})
