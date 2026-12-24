import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { draw, shapes } from './canvas'
import { chooseFile, expect, test } from './fixtures'

const strips = (page: Page) => page.locator('.marking-strip')
const bands = (page: Page) => page.locator('.canvas .marking text')

/** Right-clicks a bar of a section, away from its middle, where there can be a handle. */
async function openMenu(page: Page, bar: number): Promise<void> {
  const box = (await page.locator('.canvas .marking rect').nth(bar).boundingBox())!
  await page.mouse.click(box.x + box.width / 4, box.y + box.height / 2, { button: 'right' })
}
const choose = (page: Page, name: string) => page.getByRole('menuitemradio', { name, exact: true }).click()

test('a section has its own classification, and a higher one raises the drawing after a warning', async ({ app, page, folder }, testInfo) => {
  await draw(page, 'Section', [50, 150], [400, 350])
  await draw(page, 'Section', [450, 150], [800, 350])
  await expect(bands(page)).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED', 'UNCLASSIFIED', 'UNCLASSIFIED'])

  // The same menu as that of the drawing.
  await openMenu(page, 2)
  await expect(page.getByRole('menuitemradio')).toHaveText([/Match overall document/, /UNCLASSIFIED/, /CUI/, /SECRET$/, /SECRET\/\/REL TO USA, FVEY/, /TOP SECRET/, /Something else/])
  await expect(page.getByRole('menuitemradio', { name: 'Match overall document' })).toBeChecked()
  await expect(page.getByRole('menuitemradio', { name: 'UNCLASSIFIED' })).not.toBeChecked()
  await expect(page.getByRole('menuitemradio', { name: 'TOP SECRET' })).toBeDisabled()
  await page.screenshot({ path: testInfo.outputPath('menu.png') })
  await choose(page, 'SECRET')

  const warning = page.getByRole('dialog', { name: 'Raise the whole drawing?' })
  await expect(warning).toContainText('SECRET is higher than the classification of the drawing, which is UNCLASSIFIED')
  await page.screenshot({ path: testInfo.outputPath('warning.png') })
  await warning.getByRole('button', { name: 'Cancel' }).click()
  await expect(warning).toHaveCount(0)
  await expect(strips(page)).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED'])
  await expect(bands(page)).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED', 'UNCLASSIFIED', 'UNCLASSIFIED'])

  // The bar at the bottom works as well.
  await openMenu(page, 3)
  await choose(page, 'SECRET')
  await warning.getByRole('button', { name: 'Change both to SECRET' }).click()
  await expect(strips(page)).toHaveText(['SECRET', 'SECRET'])
  await expect(bands(page)).toHaveText(['SECRET', 'SECRET', 'SECRET', 'SECRET'])
  await page.screenshot({ path: testInfo.outputPath('raised.png') })

  // Something typed is higher than SECRET until it's moved.
  await openMenu(page, 0)
  await choose(page, 'Something else')
  const dialog = page.getByRole('dialog', { name: 'Classification of Section 1' })
  await dialog.getByRole('radio', { name: 'Something else' }).check()
  await dialog.getByRole('textbox', { name: 'Marking', exact: true }).fill('COMPANY PROPRIETARY')
  await dialog.getByRole('button', { name: 'Apply' }).click()
  await warning.getByRole('button', { name: 'Cancel' }).click()
  await openMenu(page, 0)
  const own = page.getByRole('menuitemradio', { name: 'COMPANY PROPRIETARY' })
  await own.dragTo(page.getByRole('menuitemradio', { name: 'CUI' }), { targetPosition: { x: 60, y: 4 } })
  await expect(page.getByRole('menuitemradio')).toHaveText([/Match overall document/, /UNCLASSIFIED/, /COMPANY PROPRIETARY/, /CUI/, /SECRET$/, /FVEY/, /TOP SECRET/, /Something else/])
  await own.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(bands(page)).toHaveText(['COMPANY PROPRIETARY', 'COMPANY PROPRIETARY', 'SECRET', 'SECRET'])
  await expect(strips(page)).toHaveText(['SECRET', 'SECRET'])

  // The drawing can't be lower than what's in it.
  await strips(page).first().click({ button: 'right' })
  await choose(page, 'CUI')
  const refusal = page.getByRole('dialog', { name: 'Some sections are higher' })
  await expect(refusal.getByRole('listitem')).toHaveText(['Section 2'])
  await page.screenshot({ path: testInfo.outputPath('refusal.png') })
  await refusal.getByRole('button', { name: 'Close' }).click()
  await expect(strips(page)).toHaveText(['SECRET', 'SECRET'])

  // A section takes its own along when it's exported.
  await page.locator('.canvas').click({ position: { x: 100, y: 250 } })
  await chooseFile(app, join(folder, 'one.svg'))
  await page.locator('.canvas').press('Control+e')
  await page.getByRole('radio', { name: /^Selection/ }).check()
  await page.getByRole('radio', { name: /^SVG/ }).check()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const svg = (await readFile(join(folder, 'one (SECRET).svg'))).toString()
  expect(svg.match(/>COMPANY PROPRIETARY</g)).toHaveLength(2)
  expect(svg).not.toContain('>SECRET<')
})

test('right-clicking the rest of a section still gives the usual menu', async ({ page }) => {
  await draw(page, 'Section', [100, 150], [500, 400])
  const box = (await page.locator('.canvas .marking rect').first().boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + 100, { button: 'right' })
  await expect(page.getByRole('menuitem', { name: /^Export or print/ })).toBeVisible()
  await expect(page.getByRole('menuitemradio')).toHaveCount(0)
})

test('a section matches the overall document until it gets its own classification', async ({ page }) => {
  await draw(page, 'Section', [50, 150], [400, 350])
  const change = async (name: string) => {
    await strips(page).first().click({ button: 'right' })
    await expect(page.getByRole('menuitemradio', { name: 'Match overall document' })).toHaveCount(0)
    await choose(page, name)
  }
  await change('SECRET')
  await expect(bands(page)).toHaveText(['SECRET', 'SECRET'])
  await openMenu(page, 0)
  await choose(page, 'CUI')
  await expect(bands(page)).toHaveText(['CUI', 'CUI'])
  await change('SECRET//REL TO USA, FVEY')
  await expect(bands(page)).toHaveText(['CUI', 'CUI'])

  await openMenu(page, 0)
  await expect(page.getByRole('menuitemradio', { name: 'CUI' })).toBeChecked()
  await choose(page, 'Match overall document')
  await expect(bands(page)).toHaveText(['SECRET//REL TO USA, FVEY', 'SECRET//REL TO USA, FVEY'])
  await change('UNCLASSIFIED')
  await expect(bands(page)).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED'])
})

test('asks before pasting from a higher classification', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [200, 200], [300, 300])
  await page.locator('.canvas').press('Control+a')
  // Never the real clipboard of whoever runs the tests.
  const copied = await page.evaluate(() => {
    const data = new DataTransfer()
    document.body.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: data }))
    return data.types.map((type) => [type, data.getData(type)] as const)
  })
  expect(JSON.parse(copied.find(([type]) => type === 'application/x-duranva-marking')![1])).toMatchObject({ text: 'UNCLASSIFIED' })
  const paste = (text: string) =>
    page.evaluate(
      ([copied, marking]) => {
        const data = new DataTransfer()
        for (const [type, value] of copied) data.setData(type, type.endsWith('-marking') ? marking : value)
        document.body.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
      },
      [copied, JSON.stringify({ text, colour: '#C8102E' })] as const
    )
  const question = page.getByRole('dialog', { name: 'Paste something marked SECRET?' })

  await paste('UNCLASSIFIED')
  await expect(shapes(page)).toHaveCount(2)
  await paste('SECRET')
  await expect(question).toContainText('What you copied is marked SECRET. This drawing is only UNCLASSIFIED.')
  await page.screenshot({ path: testInfo.outputPath('question.png') })
  await question.getByRole('button', { name: 'Cancel' }).click()
  await expect(shapes(page)).toHaveCount(2)

  await paste('SECRET')
  await question.getByRole('button', { name: 'Paste and keep UNCLASSIFIED' }).click()
  await expect(shapes(page)).toHaveCount(3)
  await expect(strips(page)).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED'])
  await paste('SECRET')
  await question.getByRole('button', { name: 'Paste and mark as SECRET' }).click()
  await expect(shapes(page)).toHaveCount(4)
  await expect(strips(page)).toHaveText(['SECRET', 'SECRET'])
})
