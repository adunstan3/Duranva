import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { draw } from './canvas'
import { chooseFile, expect, firstPage, test } from './fixtures'

test('exports pages as slides whose shapes can be edited, and reads them back', async ({ app, page, folder, launch }, testInfo) => {
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  const add = async (tool: string, from: [number, number], to: [number, number], text = '') => {
    await page.locator('.canvas').press('Escape')
    await draw(page, tool, from, to)
    if (!text) return
    if (tool !== 'Text') await page.keyboard.press('Enter')
    await page.keyboard.type(text)
    await page.keyboard.press('Escape')
  }
  await add('Rectangle', [120, 150], [260, 220], 'Command & control <1>')
  await add('Ellipse', [320, 150], [460, 220], 'Relay')
  await add('Polygon', [520, 150], [620, 230])
  await page.getByRole('spinbutton', { name: 'Sides' }).fill('3')
  await page.keyboard.press('Enter')
  await add('Ellipse', [660, 150], [780, 230], 'Go?')
  await add('Polygon', [120, 260], [220, 350], 'Site')
  await add('Text', [320, 260], [560, 300], 'Plain words that wrap onto a second line here')
  await add('Arrow', [262, 185], [318, 185])
  await add('Line', [620, 330], [780, 260])
  await page.locator('.canvas').press('Escape')
  await draw(page, 'Table', [330, 305], [540, 365])
  await page.keyboard.type('Callsign')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Relay <A>')
  await page.getByRole('button', { name: 'Remove column 3' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.locator('.canvas').press('Escape')
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  const canvas = page.locator('.canvas')
  for (const [name, x, y] of [['Antenna beam', 180, 440], ['Range rings', 380, 440], ['Jamming zone', 560, 440], ['Radio link', 700, 400], ['Yagi', 720, 470]] as const) {
    await page.getByRole('button', { name, exact: true }).dragTo(canvas, { targetPosition: { x, y } })
    if (/beam|rings|zone/.test(name)) {
      await page.getByRole('spinbutton', { name: 'Range' }).fill('110')
      await page.getByRole('spinbutton', { name: 'Range' }).press('Enter')
    }
  }
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Classification…' }).click()
  await page.getByRole('radio', { name: 'UNCLASSIFIED', exact: true }).check()
  await page.getByRole('button', { name: 'Apply' }).click()
  await page.keyboard.press('Escape')
  await page.screenshot({ path: testInfo.outputPath('original.png') })

  const target = join(folder, 'brief.pptx')
  await chooseFile(app, target)
  await page.keyboard.press('Control+e')
  await page.getByRole('radio', { name: /^PowerPoint/ }).check()
  await page.getByRole('button', { name: 'Export…' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const data = await readFile(target)
  await writeFile(testInfo.outputPath('brief.pptx'), data)
  const slide = strFromU8(unzipSync(data)['ppt/slides/slide1.xml']!)
  expect(slide).toContain('Command &amp; control &lt;1&gt;')
  for (const shape of ['ellipse', 'triangle', 'line']) expect(slide).toContain(`prst="${shape}"`)
  expect(slide).toContain('<a:t>Relay &lt;A&gt;</a:t>')
  expect(slide.match(/<a:tr /g)).toHaveLength(3)
  expect(slide.match(/UNCLASSIFIED/g)).toHaveLength(2)

  const next = await firstPage(await launch(`--user-data-dir=${join(folder, 'second')}`))
  await next.getByLabel('Files to import').setInputFiles(target)
  await expect(next.locator('.canvas tspan').filter({ hasText: 'Command &' })).toBeVisible()
  await next.screenshot({ path: testInfo.outputPath('reimported.png') })
})
