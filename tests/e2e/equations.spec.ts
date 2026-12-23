import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { at, box, drag, shapes } from './canvas'
import { chooseFile, expect, test } from './fixtures'

test('adds, edits, resizes and exports an equation', async ({ app, page, folder }, testInfo) => {
  await page.getByRole('button', { name: 'Equation', exact: true }).click()
  const window = page.getByRole('dialog', { name: 'Equation' })
  const field = window.getByLabel('Equation in LaTeX')
  await expect(field).toBeFocused()
  await expect(window.getByRole('button', { name: 'Add', exact: true })).toBeDisabled()

  // The buttons put the cursor where the next part goes, and take in what's selected.
  await page.keyboard.type('x = ')
  await window.getByRole('button', { name: 'Fraction' }).click()
  await page.keyboard.type('a')
  await expect(field).toHaveValue('x = \\frac{a}{}')
  await field.fill('\\frac{a')
  await expect(window.getByRole('status')).toContainText('brace')
  await expect(window.getByRole('button', { name: 'Add', exact: true })).toBeDisabled()
  await field.fill('P_r = \\frac{P_t G^2 \\lambda^2 \\sigma}{(4\\pi)^3 R^4} + \\sqrt{\\left[\\begin{matrix} a \\\\ b \\\\ c \\\\ d \\end{matrix}\\right]}')
  await expect(window.getByRole('img', { name: 'Preview' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('dialog.png') })
  await page.keyboard.press('Enter')
  await expect(window).toHaveCount(0)
  await expect(shapes(page)).toHaveCount(1)
  await expect(page.getByLabel('Layers').getByText('Equation 1')).toBeVisible()

  // Dragging a corner keeps the proportions.
  const shape = shapes(page).first().locator('.hit-area')
  const before = await box(shape)
  const canvas = (await page.locator('.canvas').boundingBox())!
  const onScreen = (await shape.boundingBox())!
  const corner: [number, number] = [onScreen.x - canvas.x + onScreen.width, onScreen.y - canvas.y + onScreen.height]
  await drag(page, corner, [corner[0] + 120, corner[1] + 10])
  const after = await box(shape)
  expect(after.width).toBeGreaterThan(before.width + 50)
  expect(after.width / after.height).toBeCloseTo(before.width / before.height, 2)
  await page.screenshot({ path: testInfo.outputPath('equation.png') })

  // Double-clicking the space between the letters opens it again.
  await page.keyboard.press('Escape')
  const now = (await shape.boundingBox())!
  await page.mouse.dblclick(now.x + 2, now.y + 2)
  await expect(field).toHaveValue(/lambda/)
  await field.fill('E = mc^2')
  await window.getByRole('button', { name: 'Done' }).click()
  await expect(shapes(page)).toHaveCount(1)
  expect((await box(shape)).width).toBeLessThan(after.width)
  await page.getByRole('button', { name: 'Edit equation' }).click()
  await expect(field).toHaveValue('E = mc^2')
  await window.getByRole('button', { name: 'Cancel' }).click()

  const target = join(folder, 'equation.pptx')
  await chooseFile(app, target)
  await page.keyboard.press('Control+e')
  await page.getByRole('radio', { name: /^PowerPoint/ }).check()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const slide = strFromU8(unzipSync(await readFile(target))['ppt/slides/slide1.xml']!)
  // One part for each of E, =, m, c and 2. The equals sign has two bars.
  expect(slide.match(/<a:path /g)).toHaveLength(6)
  await page.mouse.move(...(await at(page, 5, 5)))
})
