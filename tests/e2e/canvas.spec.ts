import { at, draw, drag, expectBox, layer, selection, shapes, showTools } from './canvas'
import { expect, test } from './fixtures'

test('draws every shape, then returns to the select tool', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [100, 120], [260, 220])
  await draw(page, 'Ellipse', [300, 120], [460, 220])
  await draw(page, 'Polygon', [130, 280], [260, 400])
  await draw(page, 'Sticky note', [300, 280], [460, 400])
  await page.keyboard.press('Escape')
  await expect(shapes(page)).toHaveCount(4)
  await expectBox(shapes(page).nth(0), { x: 100, y: 120, width: 160, height: 100 })
  await expectBox(shapes(page).nth(3), { x: 300, y: 280, width: 160, height: 120 })
  await showTools(page)
  await expect(page.getByRole('button', { name: 'Select', exact: true })).toHaveAttribute('aria-pressed', 'true')
  for (const name of ['Rectangle 1', 'Ellipse 1', 'Polygon 1', 'Note 1']) await expect(layer(page, name)).toBeVisible()
  await page.keyboard.press('Control+a')
  await page.screenshot({ path: testInfo.outputPath('shapes.png') })
})

test('adds a default shape on click and a square with Shift', async ({ page }) => {
  await page.keyboard.press('r')
  await page.mouse.click(...(await at(page, 300, 300)))
  await expectBox(shapes(page).first(), { x: 220, y: 240, width: 160, height: 120 })
  await page.keyboard.press('o')
  await page.keyboard.down('Shift')
  await drag(page, [450, 100], [550, 140])
  await page.keyboard.up('Shift')
  await expectBox(shapes(page).nth(1), { x: 450, y: 100, width: 100, height: 100 })
})

test('moves, nudges, deletes, undoes and redoes', async ({ page }) => {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  const shape = shapes(page).first()
  await drag(page, [150, 150], [250, 190])
  await expectBox(shape, { x: 200, y: 140, width: 100, height: 100 })
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  await expectBox(shape, { x: 201, y: 150, width: 100, height: 100 })
  await page.keyboard.press('Delete')
  await expect(shapes(page)).toHaveCount(0)

  await page.keyboard.press('Control+z')
  await expectBox(shape, { x: 201, y: 150, width: 100, height: 100 })
  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z')
  await expectBox(shape, { x: 100, y: 100, width: 100, height: 100 })
  await page.keyboard.press('Control+z')
  await expect(shapes(page)).toHaveCount(0)
  // There's nothing left to undo.
  await page.keyboard.press('Control+z')

  await page.keyboard.press('Control+y')
  await page.keyboard.press('Control+Shift+z')
  await expectBox(shape, { x: 200, y: 140, width: 100, height: 100 })
})

test('resizes one shape, and several together', async ({ page }) => {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await drag(page, [200, 200], [260, 240])
  await expectBox(shapes(page).first(), { x: 100, y: 100, width: 160, height: 140 })
  await page.keyboard.press('Control+z')

  await draw(page, 'Rectangle', [300, 100], [400, 200])
  await page.keyboard.press('Control+a')
  await drag(page, [400, 200], [700, 300])
  await expectBox(shapes(page).nth(0), { x: 100, y: 100, width: 200, height: 200 })
  await expectBox(shapes(page).nth(1), { x: 500, y: 100, width: 200, height: 200 })
  await page.keyboard.press('Control+z')
  await expectBox(shapes(page).nth(1), { x: 300, y: 100, width: 100, height: 100 })
})

test('Escape cancels a drag without leaving a trace', async ({ page }) => {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await drag(page, [150, 150], [300, 300], false)
  await page.keyboard.press('Control+z')
  await expectBox(shapes(page).first(), { x: 250, y: 250, width: 100, height: 100 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expectBox(shapes(page).first(), { x: 100, y: 100, width: 100, height: 100 })
  await page.keyboard.press('Control+z')
  await expect(shapes(page)).toHaveCount(0)
})

test('selects by click, Shift-click, marquee and layer', async ({ page }) => {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await draw(page, 'Ellipse', [300, 100], [400, 200])
  const rectangle = layer(page, 'Rectangle 1')
  const ellipse = layer(page, 'Ellipse 1')
  await expect(ellipse).toHaveAttribute('aria-pressed', 'true')

  await page.mouse.click(...(await at(page, 150, 150)))
  await expect(rectangle).toHaveAttribute('aria-pressed', 'true')
  await expect(ellipse).toHaveAttribute('aria-pressed', 'false')

  await page.keyboard.down('Shift')
  await page.mouse.click(...(await at(page, 350, 150)))
  await page.keyboard.up('Shift')
  await expect(rectangle).toHaveAttribute('aria-pressed', 'true')
  await expect(ellipse).toHaveAttribute('aria-pressed', 'true')

  await page.mouse.click(...(await at(page, 350, 150)))
  await expect(rectangle).toHaveAttribute('aria-pressed', 'false')

  await page.mouse.click(...(await at(page, 600, 400)))
  await expect(selection(page)).toHaveCount(0)

  await drag(page, [80, 80], [320, 250])
  await expect(rectangle).toHaveAttribute('aria-pressed', 'true')
  await expect(ellipse).toHaveAttribute('aria-pressed', 'true')

  await rectangle.click()
  await expect(ellipse).toHaveAttribute('aria-pressed', 'false')
})

test('pans and zooms without changing the drawing', async ({ page }) => {
  await draw(page, 'Rectangle', [200, 200], [300, 300])
  const shape = shapes(page).first()
  const screen = async () => (await selection(page).boundingBox())!
  const before = await screen()

  await page.keyboard.down('Space')
  await drag(page, [500, 400], [560, 430])
  await page.keyboard.up('Space')
  await expect.poll(async () => Math.round((await screen()).x - before.x)).toBe(60)

  await page.mouse.wheel(60, 30)
  await expect.poll(async () => Math.round((await screen()).x - before.x)).toBe(0)
  await expect.poll(async () => Math.round((await screen()).y - before.y)).toBe(0)

  // Zooming keeps the point under the mouse still.
  await page.mouse.move(...(await at(page, 200, 200)))
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -400)
  await page.keyboard.up('Control')
  await expect(page.getByRole('status', { name: 'Zoom' })).toHaveText('182%')
  await expect.poll(async () => Math.round((await screen()).x - before.x)).toBe(0)

  // Drawing and moving still land in the right place when zoomed.
  await drag(page, [250, 250], [250 + 100 * Math.exp(0.6), 250])
  await expectBox(shape, { x: 300, y: 200, width: 100, height: 100 })

  await page.keyboard.press('Shift+1')
  await expect(page.getByRole('status', { name: 'Zoom' })).toHaveText('200%')
  await page.keyboard.press('Control+0')
  await expect(page.getByRole('status', { name: 'Zoom' })).toHaveText('100%')
  await expectBox(shape, { x: 300, y: 200, width: 100, height: 100 })
})

test('shows the zoom for a moment when it changes', async ({ page }, testInfo) => {
  const zoom = page.getByRole('status', { name: 'Zoom' })
  await expect(zoom).toHaveCount(0)
  await page.keyboard.press('Control+=')
  await expect(zoom).toBeVisible()
  await expect(zoom).toHaveText('125%')
  await page.screenshot({ path: testInfo.outputPath('zoom.png') })
  await expect(zoom).toBeHidden()
  await page.keyboard.press('Control+-')
  await expect(zoom).toBeVisible()
  await expect(zoom).toHaveText('100%')
  // Moving around isn't zooming.
  await expect(zoom).toBeHidden()
  await page.mouse.move(700, 500)
  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(100)
  await expect(zoom).toBeHidden()
})
