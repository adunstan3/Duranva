import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { at, box, drag, draw, expectBox, layer, shapes } from './canvas'
import { chooseFile, expect, firstPage, test } from './fixtures'

test('styles shapes, and undoes each change in one step', async ({ page }) => {
  await draw(page, 'Rectangle', [100, 100], [300, 200])
  const group = shapes(page).first()
  const rect = group.locator('rect')

  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await expect(rect).toHaveAttribute('fill', '#D32F2F')
  await page.getByLabel('Hex colour').fill('00ff88')
  await page.getByLabel('Hex colour').press('Enter')
  await expect(rect).toHaveAttribute('fill', '#00FF88')
  await page.keyboard.press('Escape')

  await page.getByRole('spinbutton', { name: 'Width' }).fill('6')
  await page.getByRole('spinbutton', { name: 'Width' }).press('Enter')
  await expect(rect).toHaveAttribute('stroke-width', '6')
  await page.getByLabel('Border style').selectOption('dashed')
  await expect(rect).toHaveAttribute('stroke-dasharray', '24 18')
  await page.getByRole('spinbutton', { name: 'Corners' }).fill('20')
  await page.getByRole('spinbutton', { name: 'Corners' }).press('Enter')
  await expect(rect).toHaveAttribute('rx', '20')

  // Dragging the slider previews every step but makes a single undoable change.
  const slider = (await page.getByLabel('Opacity', { exact: true }).last().boundingBox())!
  await page.mouse.move(slider.x + slider.width - 8, slider.y + slider.height / 2)
  await page.mouse.down()
  await page.mouse.move(slider.x + slider.width / 2, slider.y + slider.height / 2, { steps: 8 })
  await page.mouse.up()
  expect(Number(await group.getAttribute('opacity'))).toBeCloseTo(0.5, 1)
  await page.keyboard.press('Control+z')
  await expect(group).toHaveAttribute('opacity', '1')
  await page.keyboard.press('Control+z')
  await expect(rect).toHaveAttribute('rx', '0')

  // Undoing works from the setting that was just changed, but not while a value is being typed.
  const style = page.getByLabel('Border style')
  await style.focus()
  await style.selectOption('dashed')
  await expect(rect).toHaveAttribute('stroke-dasharray', /./)
  await expect(style).toBeFocused()
  await page.keyboard.press('Control+z')
  await expect(style).toHaveValue('solid')
  await page.keyboard.press('Control+Shift+z')
  await expect(style).toHaveValue('dashed')
  const corners = page.getByRole('spinbutton', { name: 'Corners' })
  await corners.focus()
  await page.keyboard.type('7')
  await page.keyboard.press('Control+z')
  await expect(style).toHaveValue('dashed')
})

test('remembers saved colours', async ({ page }) => {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.getByLabel('Hex colour').fill('#123456')
  await page.getByLabel('Hex colour').press('Enter')
  await expect(shapes(page).first().locator('rect')).toHaveAttribute('fill', '#123456')
  await page.getByRole('button', { name: 'Save to My colours' }).click()
  await expect(page.getByRole('button', { name: '#123456' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'New drawing' }).click()
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.getByRole('button', { name: '#123456' }).click()
  await expect(shapes(page).first().locator('rect')).toHaveAttribute('fill', '#123456')
})

test('double-click types wrapped text into a shape', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [100, 100], [300, 220])
  await page.mouse.dblclick(...(await at(page, 200, 160)))
  await page.keyboard.type('Phased array radar with a wide field of view')
  await page.keyboard.press('Escape')
  const group = shapes(page).first()
  const lines = group.locator('tspan')
  await expect(lines.first()).toHaveText('Phased array radar')
  expect(await lines.count()).toBeGreaterThan(1)
  const text = await box(group.locator('text'))
  expect(text.x).toBeGreaterThanOrEqual(100)
  expect(text.x + text.width).toBeLessThanOrEqual(300)

  await page.getByRole('button', { name: 'Bold' }).click()
  await expect(group.locator('text')).toHaveAttribute('font-weight', '700')
  await expect(page.getByLabel('Font', { exact: true })).toHaveValue('Calibri')
  // Letters typed into the text must not have triggered tool shortcuts.
  await expect(shapes(page)).toHaveCount(1)
  await page.screenshot({ path: testInfo.outputPath('text.png') })

  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expect(group.locator('text')).toHaveCount(0)
})

test('text boxes grow, re-wrap, stretch and scale', async ({ page }, testInfo) => {
  await page.keyboard.press('t')
  await page.mouse.click(...(await at(page, 100, 100)))
  await page.keyboard.type('Range rings and beam width')
  await page.mouse.click(...(await at(page, 600, 500)))
  const label = shapes(page).first()
  await expect(layer(page, 'Range rings and beam width')).toBeVisible()
  const height = (await box(label.locator('rect'))).height
  const lines = await label.locator('tspan').count()

  await page.mouse.click(...(await at(page, 120, 115)))
  await drag(page, [340, 100 + height / 2], [220, 100 + height / 2])
  await expect.poll(() => label.locator('tspan').count()).toBeGreaterThan(lines)
  const narrow = await box(label.locator('rect'))
  expect(narrow.width).toBeCloseTo(120)
  expect(narrow.height).toBeGreaterThan(height)

  // One line has handles on its sides too. A corner changes the shape of the box, not the letters.
  await drag(page, [220, 100 + narrow.height], [500, 300])
  await expectBox(label.locator('rect'), { x: 100, y: 100, width: 400, height: 200 })
  await expect(label.locator('tspan')).toHaveCount(1)
  await expect(label.locator('text')).toHaveAttribute('font-size', '28')
  await page.getByRole('button', { name: 'Align centre' }).click()
  await page.getByLabel('Vertical position').selectOption('middle')
  const middle = async () => {
    const [words, frame] = [await box(label.locator('text')), await box(label.locator('rect'))]
    return [words.x + words.width / 2 - frame.x - frame.width / 2, words.y + words.height / 2 - frame.y - frame.height / 2]
  }
  for (const [from, to] of [[[500, 200], [440, 200]], [[270, 300], [270, 260]]] as const) {
    await drag(page, [...from], [...to])
    const [x, y] = await middle()
    expect(Math.abs(x!)).toBeLessThan(2)
    expect(Math.abs(y!)).toBeLessThan(4)
  }
  await expectBox(label.locator('rect'), { x: 100, y: 100, width: 340, height: 160 })
  await page.screenshot({ path: testInfo.outputPath('text-box.png') })
  for (let i = 0; i < 5; i++) await page.keyboard.press('Control+z')
  await expectBox(label.locator('rect'), { x: 100, y: 100, width: 120, height: narrow.height })

  // Shift keeps the proportions, which scales the letters.
  await page.keyboard.down('Shift')
  await drag(page, [220, 100 + narrow.height], [340, 100 + narrow.height * 2])
  await page.keyboard.up('Shift')
  await expect(label.locator('text')).toHaveAttribute('font-size', '56')
  await expectBox(label.locator('rect'), { x: 100, y: 100, width: 240, height: narrow.height * 2 })
})

test('an empty text box leaves nothing behind', async ({ page }) => {
  await page.keyboard.press('t')
  await page.mouse.click(...(await at(page, 100, 100)))
  await expect(page.getByLabel('Edit text')).toBeFocused()
  await page.mouse.click(...(await at(page, 500, 400)))
  await expect(page.getByLabel('Edit text')).toHaveCount(0)
  await expect(shapes(page)).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await expect(shapes(page)).toHaveCount(0)
})

test('one polygon tool draws shapes with any number of sides, flat side down', async ({ page }, testInfo) => {
  const corners = () =>
    shapes(page).last().locator('polygon').evaluate((e: SVGPolygonElement) => Array.from(e.points, ({ x, y }) => ({ x, y })))
  await expect(page.getByRole('button', { name: /Triangle|Diamond/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Polygon' }).click()
  await page.getByRole('button', { name: 'More sides' }).click()
  await page.getByRole('button', { name: 'More sides' }).click()
  await page.screenshot({ path: testInfo.outputPath('tool.png') })
  await page.keyboard.down('Shift')
  await drag(page, [100, 100], [300, 300])
  await page.keyboard.up('Shift')
  expect(await corners()).toHaveLength(8)
  await expectBox(shapes(page).last().locator('polygon'), { x: 100, y: 100, width: 200, height: 200 })
  expect((await corners()).filter(({ y }) => Math.abs(y - 300) < 0.01)).toHaveLength(2)

  // The next one has as many, and it can still be changed.
  await draw(page, 'Polygon', [400, 100], [600, 300])
  expect(await corners()).toHaveLength(8)
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Fewer sides' }).click()
  await expect.poll(async () => (await corners()).length).toBe(4)
  expect((await corners()).filter(({ x, y }) => x === 400 && Math.abs(y - 300) < 0.01)).toHaveLength(1)
  await page.getByRole('button', { name: 'Fewer sides' }).click()
  await expect(page.getByRole('button', { name: 'Fewer sides' })).toBeDisabled()
  await page.screenshot({ path: testInfo.outputPath('sides.png') })
})

test('draws a 13-sided shape and turns it into a star', async ({ page }, testInfo) => {
  await draw(page, 'Polygon', [100, 100], [300, 300])
  const sides = page.getByRole('spinbutton', { name: 'Sides' })
  const points = async () => (await shapes(page).last().locator('polygon').getAttribute('points'))!.split(' ').length
  await sides.fill('13')
  await sides.press('Enter')
  await expect.poll(points).toBe(13)
  await sides.fill('2')
  await sides.press('Enter')
  await expect.poll(points).toBe(3)
  await page.keyboard.press('Control+z')
  await expect.poll(points).toBe(13)

  await draw(page, 'Polygon', [400, 100], [600, 300])
  await page.getByLabel('Star').fill('45')
  await expect.poll(points).toBe(12)
  await page.screenshot({ path: testInfo.outputPath('polygons.png') })
})

test('the text settings work while typing in a shape', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [100, 100], [340, 220])
  await page.mouse.dblclick(...(await at(page, 220, 160)))
  const field = page.getByLabel('Edit text')
  await page.keyboard.type('Relay')
  await expect(page.getByRole('toolbar', { name: 'Properties' })).toBeVisible()

  await page.getByRole('button', { name: 'Bold' }).click()
  await expect(field).toHaveCSS('font-weight', '700')
  await expect(field).toBeFocused()
  await page.keyboard.type(' site')

  await page.getByLabel('Font', { exact: true }).selectOption('Arial')
  await expect(field).toBeFocused()
  await page.getByLabel('Size', { exact: true }).fill('30')
  await page.keyboard.press('Enter')
  await expect(field).toBeFocused()
  await page.getByRole('toolbar', { name: 'Properties' }).getByRole('button', { name: 'Text' }).click()
  await page.getByRole('button', { name: 'Purple' }).click()
  await expect(field).toHaveCSS('color', 'rgb(123, 31, 162)')
  await page.screenshot({ path: testInfo.outputPath('typing.png') })

  // A click elsewhere finishes, even while a setting has the focus.
  await page.getByLabel('Size', { exact: true }).click()
  await page.mouse.click(...(await at(page, 600, 500)))
  await expect(field).toHaveCount(0)
  const text = shapes(page).first().locator('text')
  await expect(text).toHaveText('Relay site')
  await expect(text).toHaveAttribute('font-size', '30')

  // The typing and its settings are undone together.
  await page.keyboard.press('Control+z')
  await expect(shapes(page).first().locator('text')).toHaveCount(0)
})

test('the text settings work while typing a new text box', async ({ page }) => {
  await page.keyboard.press('t')
  await page.mouse.click(...(await at(page, 100, 100)))
  await page.getByRole('button', { name: 'Italic' }).click()
  await page.keyboard.type('Uplink')
  await page.keyboard.press('Escape')
  await expect(shapes(page).first().locator('text')).toHaveAttribute('font-style', 'italic')
})

test('text can be struck through, or a list', async ({ page, app, folder, launch }, testInfo) => {
  await page.keyboard.press('t')
  await page.mouse.click(...(await at(page, 100, 100)))
  await page.getByRole('button', { name: 'Bullet list' }).click()
  await page.keyboard.type('Check the mast')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Point the antenna at the relay site on the far side of the ridge')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Report')
  // The words must not jump when typing ends, so both have to wrap in the same places.
  const typed = await page.locator('.text-editor').evaluate((field: HTMLTextAreaElement) => [field.scrollHeight, field.clientHeight])
  expect(Math.abs(typed[0]! - typed[1]!)).toBeLessThan(2)
  await page.screenshot({ path: testInfo.outputPath('typing-list.png') })
  await page.keyboard.press('Escape')
  const [markers, words] = [shapes(page).first().locator('text').nth(0), shapes(page).first().locator('text').nth(1)]
  await expect(markers.locator('tspan')).toHaveText(['•', '•', '•'])
  await page.getByRole('button', { name: 'Numbered list' }).click()
  await expect(markers.locator('tspan')).toHaveText(['1.', '2.', '3.'])
  await page.getByRole('button', { name: 'Strikethrough' }).click()
  await expect(words).toHaveAttribute('text-decoration', 'line-through')
  await expect(markers).not.toHaveAttribute('text-decoration', /./)
  await page.screenshot({ path: testInfo.outputPath('list.png') })

  // PowerPoint gets a real list, which comes back as one.
  const target = join(folder, 'list.pptx')
  await chooseFile(app, target)
  await page.keyboard.press('Control+e')
  await page.getByRole('radio', { name: /^PowerPoint/ }).check()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const slide = strFromU8(unzipSync(await readFile(target))['ppt/slides/slide1.xml']!)
  expect(slide.match(/buAutoNum/g)).toHaveLength(3)
  expect(slide).toContain('strike="sngStrike"')
  const next = await firstPage(await launch(`--user-data-dir=${join(folder, 'second')}`))
  await next.getByLabel('Files to import').setInputFiles(target)
  await expect(next.locator('.canvas tspan').filter({ hasText: /^\d\.$/ })).toHaveText(['1.', '2.', '3.'])

  await page.getByRole('button', { name: 'Numbered list' }).click()
  await expect(shapes(page).first().locator('text')).toHaveCount(1)
})

test('new shapes are blue without a border, and a border colour gives them one', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [450, 320])
  const shape = page.locator('.canvas [data-element-id] :is(rect, path)').first()
  await expect(shape).toHaveAttribute('fill', '#C1D2DE')
  await expect(page.getByLabel('Width', { exact: true })).toHaveValue('0')
  await page.screenshot({ path: testInfo.outputPath('blue.png') })
  // Its swatch says there's no colour, like the one of the fill does.
  const border = page.getByRole('button', { name: 'Border', exact: true })
  const width = page.getByLabel('Width', { exact: true })
  await expect(border.locator('.swatch')).toHaveClass(/none/)
  await border.click()
  await page.screenshot({ path: testInfo.outputPath('no-border.png') })
  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await expect(width).toHaveValue('2')
  await expect(border.locator('.swatch')).not.toHaveClass(/none/)
  await expect(shape).toHaveAttribute('stroke', '#D32F2F')

  await page.getByRole('button', { name: 'No colour' }).click()
  await expect(width).toHaveValue('0')
  await expect(border.locator('.swatch')).toHaveClass(/none/)
  await expect(shape).toHaveAttribute('stroke', 'none')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+z')
  await expect(width).toHaveValue('2')

  // An arrow without a line would be nothing at all.
  await page.getByRole('button', { name: 'Arrow', exact: true }).click()
  await drag(page, [600, 400], [750, 480])
  await page.getByRole('button', { name: 'Line', exact: true }).last().click()
  await expect(page.getByRole('dialog', { name: 'Line colour' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'No colour' })).toHaveCount(0)
})

test('offers the Durandal colours from lightest to darkest', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [450, 320])
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  const names = await page.locator('.swatches').first().locator('button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label')))
  expect(names).toEqual(['White', 'Light Grey', 'Blue 25', 'Blue 50', 'Blue 75', 'Highlight Blue', 'Durandal Blue', 'Black', 'No colour'])
  await page.screenshot({ path: testInfo.outputPath('palette.png') })
})
