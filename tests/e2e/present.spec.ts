import { draw } from './canvas'
import { expect, test } from './fixtures'

test('presents pages one at a time', async ({ page }, testInfo) => {
  for (const colour of ['first', 'second']) {
    await page.getByRole('button', { name: 'Section', exact: true }).click()
    await page.getByRole('button', { name: 'Slide (16:9)' }).click()
    await draw(page, 'Text', [400, 300], [800, 340])
    await page.keyboard.type(`The ${colour} slide`)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
  }
  await page.keyboard.press('F5')
  const show = page.getByRole('dialog', { name: 'Presentation' })
  await expect(show.locator('tspan')).toHaveText('The first slide')
  await page.keyboard.press('ArrowRight')
  await expect(show.locator('tspan')).toHaveText('The second slide')
  await expect(show).toContainText('2 of 2')
  await page.keyboard.press('ArrowRight')
  await page.screenshot({ path: testInfo.outputPath('show.png') })
  await show.click({ button: 'right', position: { x: 100, y: 100 } })
  await expect(show.locator('tspan')).toHaveText('The first slide')
  // Tool and delete keys must not reach the drawing behind it.
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Delete')
  await page.keyboard.press('Escape')
  await expect(show).toHaveCount(0)
  await expect(page.locator('.canvas tspan')).toHaveCount(2)
})

test('presents the whole canvas when there are no pages', async ({ page }) => {
  await draw(page, 'Rectangle', [200, 200], [300, 260])
  await page.getByRole('button', { name: 'View', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Presentation mode' }).click()
  const show = page.getByRole('dialog', { name: 'Presentation' })
  await expect(show.locator('[data-element-id]')).toHaveCount(1)
  await show.getByRole('button', { name: 'Stop' }).click()
  await expect(show).toHaveCount(0)
})
