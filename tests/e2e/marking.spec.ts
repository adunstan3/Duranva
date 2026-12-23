import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { draw } from './canvas'
import { chooseFile, expect, test } from './fixtures'

test('marks pages and exports with a classification', async ({ app, page, folder }, testInfo) => {
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  await draw(page, 'Rectangle', [350, 250], [500, 350])
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Classification…' }).click()
  await page.getByRole('radio', { name: 'SECRET', exact: true }).check()
  await page.screenshot({ path: testInfo.outputPath('dialog.png') })
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.locator('.canvas .marking text')).toHaveText(['SECRET', 'SECRET'])
  await page.screenshot({ path: testInfo.outputPath('marked.png') })

  const target = join(folder, 'marked.svg')
  await chooseFile(app, target)
  await page.keyboard.press('Control+e')
  await page.getByRole('radio', { name: /^SVG/ }).check()
  await page.getByRole('button', { name: 'Export…' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect((await readFile(target, 'utf8')).match(/>SECRET</g)).toHaveLength(2)
})
