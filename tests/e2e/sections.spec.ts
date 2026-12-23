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

test('sections bump into each other and stay behind everything', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [150, 150], [250, 250])
  await page.mouse.click(...(await at(page, 700, 550)))
  await draw(page, 'Section', [100, 120], [300, 320])
  await draw(page, 'Section', [450, 120], [650, 320])
  // What sticks out of one section is not covered by the next.
  await expect.poll(() => page.locator('.layer-name').allTextContents()).toEqual(['Section 1', 'Rectangle 1', 'Section 2'])
  const boxes = shapes(page)
  await expectBox(boxes.nth(1), { x: 450, y: 120, width: 200, height: 200 })

  // Stops at the edge while it's still being dragged, and slides along it.
  const drop = await at(page, 390, 260)
  await page.mouse.move(...(await at(page, 550, 220)))
  await page.mouse.down()
  await page.mouse.move(...drop, { steps: 8 })
  await expectBox(boxes.nth(1), { x: 300, y: 160, width: 200, height: 200 })
  await page.screenshot({ path: testInfo.outputPath('bumped.png') })
  await page.mouse.up()
  await expectBox(boxes.nth(1), { x: 300, y: 160, width: 200, height: 200 })

  // Resizing and drawing stop there too.
  await drag(page, [300, 260], [200, 260])
  await expectBox(boxes.nth(1), { x: 300, y: 160, width: 200, height: 200 })
  await page.keyboard.press('Control+z')
  await page.mouse.click(...(await at(page, 700, 550)))
  await draw(page, 'Section', [330, 340], [380, 200])
  await draw(page, 'Section', [320, 400], [120, 250])
  const all = await boxes.evaluateAll((list) => list.filter((e) => e.querySelector('rect[fill="#FFFFFF"]')).map((e) => e.querySelector('rect')!.getBoundingClientRect().toJSON() as DOMRect))
  expect(all.length).toBeGreaterThan(2)
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
    expect(a.x < b.x + b.width - 2 && b.x < a.x + a.width - 2 && a.y < b.y + b.height - 2 && b.y < a.y + a.height - 2).toBe(false)
  }))

  // There is no layer to change.
  await layer(page, 'Section 1').click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Bring to front' })).toHaveCount(0)
})
