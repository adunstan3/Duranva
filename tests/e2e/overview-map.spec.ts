import { draw } from './canvas'
import { expect, test } from './fixtures'

test('the minimap shows everything and moves the view', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [200, 100], [400, 220])
  await draw(page, 'Ellipse', [700, 350], [850, 450])
  const canvas = page.locator('.canvas')
  for (let i = 0; i < 4; i++) await canvas.press('Control+=')
  await canvas.press('Shift+M')
  const map = page.getByRole('img', { name: 'Minimap' })
  await expect(map.locator('[data-element-id]')).toHaveCount(2)
  await page.screenshot({ path: testInfo.outputPath('map.png') })

  const target = map.locator('ellipse')
  const middle = async () => {
    const { x, y, width, height } = (await target.boundingBox())!
    return [x + width / 2, y + height / 2] as const
  }
  await page.mouse.move(...(await middle()))
  await page.mouse.down()
  await page.mouse.up()
  const box = (await page.locator('.canvas ellipse').boundingBox())!
  const view = (await canvas.boundingBox())!
  expect(box.x + box.width / 2).toBeCloseTo(view.x + view.width / 2, -1)
  expect(box.y + box.height / 2).toBeCloseTo(view.y + view.height / 2, -1)

  await page.getByRole('button', { name: 'View', exact: true }).click()
  await page.screenshot({ path: testInfo.outputPath('view-menu.png') })
  await page.getByRole('menuitemcheckbox', { name: 'Minimap', checked: true }).click()
  await expect(map).toHaveCount(0)
})
