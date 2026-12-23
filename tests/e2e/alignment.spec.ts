import { at, draw, drag, expectBox, shapes } from './canvas'
import { expect, test } from './fixtures'

test('snaps to other shapes with guides, unless Ctrl is held', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await draw(page, 'Ellipse', [400, 300], [500, 400])
  await drag(page, [450, 350], [450, 154], false)
  await expect(page.getByTestId('guide').first()).toBeAttached()
  await page.screenshot({ path: testInfo.outputPath('guides.png') })
  await page.mouse.up()
  await expect(page.getByTestId('guide')).toHaveCount(0)
  await expectBox(shapes(page).nth(1), { x: 400, y: 100, width: 100, height: 100 })

  await page.keyboard.down('Control')
  await drag(page, [450, 150], [450, 154])
  await page.keyboard.up('Control')
  await expectBox(shapes(page).nth(1), { x: 400, y: 104, width: 100, height: 100 })
})

test('lines up a selection from the Align menu', async ({ page }) => {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await draw(page, 'Ellipse', [400, 300], [500, 400])
  await page.keyboard.press('Control+a')
  await page.getByRole('button', { name: 'Align', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Space evenly across' })).toBeDisabled()
  await page.getByRole('button', { name: 'Line up tops' }).click()
  await expectBox(shapes(page).nth(1), { x: 400, y: 100, width: 100, height: 100 })
})

test('shows the rulers when asked, and remembers that', async ({ page }) => {
  await expect(page.getByTestId('rulers')).toHaveCount(0)
  await page.mouse.click(...(await at(page, 400, 300)))
  await page.keyboard.press('Shift+R')
  await expect(page.locator('.ruler-x')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'New drawing' }).click()
  await page.getByRole('button', { name: 'View', exact: true }).click()
  await page.getByRole('menuitemcheckbox', { name: 'Rulers', checked: true }).click()
  await expect(page.getByTestId('rulers')).toHaveCount(0)
})

test('catches at one to one while drawing and resizing', async ({ page }, testInfo) => {
  const mark = page.getByTestId('square-mark')
  await page.keyboard.press('r')
  await drag(page, [200, 150], [350, 296], false)
  await expect(mark).toHaveText('1:1')
  await page.mouse.up()
  await expect(mark).toHaveCount(0)
  await expectBox(shapes(page).first(), { x: 200, y: 150, width: 146, height: 146 })

  await drag(page, [346, 223], [450, 223])
  await expectBox(shapes(page).first(), { x: 200, y: 150, width: 250, height: 146 })
  await drag(page, [450, 296], [430, 377], false)
  await expect(mark).toHaveCount(1)
  await page.screenshot({ path: testInfo.outputPath('square.png') })
  await page.mouse.up()
  await expectBox(shapes(page).first(), { x: 200, y: 150, width: 227, height: 227 })

  // Not when it's far from square, or while Ctrl is held.
  await drag(page, [427, 263], [447, 263], false)
  await expect(mark).toHaveCount(0)
  await page.mouse.up()
  await page.keyboard.down('Control')
  await drag(page, [447, 263], [430, 263])
  await page.keyboard.up('Control')
  await expectBox(shapes(page).first(), { x: 200, y: 150, width: 230, height: 227 })
})

test('catches at one to one on turned shapes and when cropping', async ({ page }) => {
  const mark = page.getByTestId('square-mark')
  const field = page.getByRole('spinbutton', { name: 'Rotation' })
  const pull = async (handle: string, x: number, y: number) => {
    const box = (await page.locator(`[data-handle="${handle}"]`).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + x, box.y + box.height / 2 + y, { steps: 4 })
    await expect(mark).toHaveCount(1)
    await page.mouse.up()
  }
  const size = async () => {
    const box = page.getByTestId('selection-box')
    return [Number(await box.getAttribute('width')), Number(await box.getAttribute('height'))].map(Math.round)
  }
  await draw(page, 'Rectangle', [300, 200], [500, 300])
  await field.fill('90')
  await field.press('Enter')
  // Its right side now points down.
  await pull('e', 0, -96)
  expect(await size()).toEqual([100, 100])

  await page.keyboard.press('Delete')
  await page.getByLabel('Image files').setInputFiles({
    name: 'Wide.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#084A79"/></svg>')
  })
  await expect(shapes(page)).toHaveCount(1)
  await pull('w', 197, 0)
  expect(await size()).toEqual([200, 200])
})
