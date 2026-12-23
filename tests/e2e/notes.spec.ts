import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { draw } from './canvas'
import { chooseFile, expect, test } from './fixtures'

test('keeps sticky notes out of exports unless asked', async ({ app, page, folder }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await draw(page, 'Sticky note', [400, 200], [560, 320])
  await page.keyboard.type('Check this frequency')
  await page.keyboard.press('Escape')
  await page.screenshot({ path: testInfo.outputPath('note.png') })
  const save = async (name: string, withNotes: boolean) => {
    const target = join(folder, name)
    await chooseFile(app, target)
    await page.keyboard.press('Control+e')
    await page.getByRole('radio', { name: 'Whole canvas' }).check()
    await page.getByRole('radio', { name: /^SVG/ }).check()
    await page.getByRole('checkbox', { name: 'Include sticky notes' }).setChecked(withNotes)
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    return readFile(target, 'utf8')
  }
  expect(await save('plain.svg', false)).not.toContain('frequency')
  expect(await save('notes.svg', true)).toContain('frequency')
})
