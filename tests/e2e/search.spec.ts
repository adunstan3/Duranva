import { draw, selection, shapes } from './canvas'
import { expect, test } from './fixtures'

test('finds actions, objects and symbols from the keyboard', async ({ page }, testInfo) => {
  const search = async (text: string) => {
    await page.keyboard.press('Control+k')
    await page.keyboard.type(text)
  }
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await page.keyboard.press('Enter')
  await page.keyboard.type('Relay Alpha')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(selection(page)).toHaveCount(0)

  await search('alpha')
  await expect(page.getByRole('option').first()).toContainText('Relay Alpha')
  await page.keyboard.press('Enter')
  await expect(selection(page)).toBeVisible()

  await search('dupl')
  await page.keyboard.press('Enter')
  await expect(shapes(page)).toHaveCount(2)

  await search('yagi')
  await page.screenshot({ path: testInfo.outputPath('search.png') })
  await page.keyboard.press('Enter')
  await expect(shapes(page)).toHaveCount(3)

  await search('zzz')
  await expect(page.getByText('Nothing matches')).toBeVisible()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
