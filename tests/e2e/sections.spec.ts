import { at, draw, drag, expectBox, layer, selection, shapes } from './canvas'
import { expect, test } from './fixtures'

test('a section carries its contents, and can be renamed', async ({ page }, testInfo) => {
  await draw(page, 'Section', [100, 100], [500, 400])
  await draw(page, 'Rectangle', [150, 150], [250, 250])

  // Dragging from an empty part selects what's inside instead of moving the section.
  await page.mouse.click(...(await at(page, 700, 500)))
  await drag(page, [130, 130], [300, 300])
  await expect(layer(page, 'Rectangle 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(layer(page, 'Section 1')).toHaveAttribute('aria-pressed', 'false')

  await drag(page, [120, 92], [220, 142])
  await expectBox(shapes(page).nth(1), { x: 250, y: 200, width: 100, height: 100 })

  await page.mouse.dblclick(...(await at(page, 220, 142)))
  await page.getByLabel('Section name').fill('Site layout')
  await page.getByLabel('Section name').press('Enter')
  await expect(layer(page, 'Site layout')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('section.png') })
})

test('adds sections of a fixed size', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  const sizes = page.getByRole('dialog', { name: 'Add a section' })
  await expect(sizes.getByRole('button').first()).toHaveText('Custom')
  await page.screenshot({ path: testInfo.outputPath('sizes.png') })
  await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  await expect(layer(page, 'Section 1')).toBeVisible()
  await expect(selection(page)).toBeVisible()
  await expect(page.locator('.handle')).toHaveCount(0)
  await page.getByLabel('Section size').selectOption('a4-portrait')
  await expect.poll(() => shapes(page).first().locator('rect').first().getAttribute('height')).toBe('1123')
  await page.screenshot({ path: testInfo.outputPath('page.png') })
})
