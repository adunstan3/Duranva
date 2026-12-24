import { expect, test } from './fixtures'

test('builds a legend from what is on the page', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  for (const name of ['Yagi', 'Loop']) await page.getByRole('button', { name, exact: true }).click()
  for (const at of [0, 1, 4, 7]) await page.locator('.library details').filter({ hasText: 'Coverage and links' }).locator('.tile, button').nth(at).click()
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Add or update legend' }).click()
  await expect(page.locator('.canvas tspan').filter({ hasText: 'Legend' })).toBeVisible()
  await expect(page.locator('.canvas tspan').filter({ hasText: 'Yagi' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('legend.png') })
})

test('keeps the size of a scaled legend, and grows for a new item', async ({ page }, testInfo) => {
  const add = async (name: string) => {
    await page.getByRole('button', { name: 'Library', exact: true }).click()
    await page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('button', { name: 'Library', exact: true }).click()
  }
  const update = async () => {
    await page.getByRole('button', { name: 'Tools', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Add or update legend' }).click()
  }
  const frame = page.locator('.canvas rect[fill="#FFFFFF"][stroke-width="1"]')
  await add('Yagi')
  await update()
  const first = (await frame.boundingBox())!
  const handle = (await page.locator('[data-handle="se"]').boundingBox())!
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + 100, handle.y + 100, { steps: 5 })
  await page.mouse.up()
  const scaled = (await frame.boundingBox())!
  expect(scaled.width).toBeGreaterThan(first.width + 50)
  await page.screenshot({ path: testInfo.outputPath('scaled.png') })

  await add('Loop')
  await update()
  await expect(page.locator('.canvas tspan').filter({ hasText: 'Loop' })).toBeVisible()
  const grown = (await frame.boundingBox())!
  expect(Math.abs(grown.width - scaled.width)).toBeLessThan(2)
  expect(grown.height).toBeGreaterThan(scaled.height + 40)
  await page.screenshot({ path: testInfo.outputPath('grown.png') })
})

test('pans to a legend that is added out of sight', async ({ page }) => {
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await page.getByRole('button', { name: 'Yagi', exact: true }).click()
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  const canvas = (await page.locator('.canvas').boundingBox())!
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
  await page.mouse.wheel(0, 3000)
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Add or update legend' }).click()
  const title = page.locator('.canvas tspan').filter({ hasText: 'Legend' })
  await expect
    .poll(async () => {
      const box = await title.boundingBox()
      return !!box && box.x > canvas.x && box.x + box.width < canvas.x + canvas.width && box.y > canvas.y && box.y + box.height < canvas.y + canvas.height
    })
    .toBe(true)
})
