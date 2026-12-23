import { readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { draw } from './canvas'
import { chooseFile, expect, test } from './fixtures'

test('marks the canvas, pages and exports with a classification', async ({ app, page, folder }, testInfo) => {
  const strips = page.locator('.marking-strip')
  await expect(strips).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED'])
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  await draw(page, 'Rectangle', [350, 250], [500, 350])
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Classification', exact: true }).click()
  await expect(page.getByRole('radio', { name: 'UNCLASSIFIED' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'No marking' })).toHaveCount(0)
  await expect(page.getByRole('radio', { name: 'TOP SECRET' })).toBeDisabled()
  await page.getByRole('radio', { name: 'SECRET', exact: true }).check()
  await page.screenshot({ path: testInfo.outputPath('dialog.png') })
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.locator('.canvas .marking text')).toHaveText(['SECRET', 'SECRET'])
  await expect(strips).toHaveText(['SECRET', 'SECRET'])
  // One along the whole top of the canvas, and one along the whole bottom.
  const area = (await page.getByRole('main', { name: 'Canvas' }).boundingBox())!
  const [top, bottom] = [(await strips.first().boundingBox())!, (await strips.last().boundingBox())!]
  expect(top).toMatchObject({ x: area.x, y: area.y, width: area.width })
  expect(bottom).toMatchObject({ x: area.x, width: area.width })
  expect(bottom.y + bottom.height).toBeCloseTo(area.y + area.height, 0)
  await page.screenshot({ path: testInfo.outputPath('marked.png') })

  const target = join(folder, 'marked.svg')
  await chooseFile(app, target)
  await page.keyboard.press('Control+e')
  await page.getByRole('radio', { name: /^SVG/ }).check()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Its name says so too, although the one that was typed didn't.
  expect((await readFile(join(folder, 'marked (SECRET).svg'), 'utf8')).match(/>SECRET</g)).toHaveLength(2)
})

test('puts the strips above and below a picture of the selection', async ({ app, page, folder }, testInfo) => {
  await draw(page, 'Rectangle', [350, 250], [650, 400])
  const target = join(folder, 'selection.png')
  await chooseFile(app, target)
  await page.keyboard.press('Control+e')
  await page.getByRole('radio', { name: /^PNG/ }).check()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const picture = await readFile(target)
  await writeFile(testInfo.outputPath('selection.png'), picture)
  const colours = await page.evaluate(async (data) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(data)]))
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    context.drawImage(image, 0, 0)
    const at = (y: number) => [...context.getImageData(3, y, 1, 1).data.slice(0, 3)]
    return [at(3), at(image.height / 2), at(image.height - 4)]
  }, [...picture])
  const green = [0, 0x7a, 0x33]
  expect(colours).toEqual([green, [0xc1, 0xd2, 0xde], green])
})

test('right-clicking a strip changes the classification', async ({ page }, testInfo) => {
  const strips = page.locator('.marking-strip')
  await strips.first().click({ button: 'right' })
  await expect(page.getByRole('menuitemradio', { name: 'UNCLASSIFIED' })).toBeChecked()
  await expect(page.getByRole('menuitemradio')).toHaveText([/UNCLASSIFIED/, /CUI/, /SECRET/, /TOP SECRET/, /Something else/])
  await page.screenshot({ path: testInfo.outputPath('menu.png') })
  // Shown, but clicking it does nothing.
  const topSecret = page.getByRole('menuitemradio', { name: 'TOP SECRET' })
  await expect(topSecret).toBeDisabled()
  await topSecret.click({ force: true })
  await expect(strips).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED'])
  await page.getByRole('menuitemradio', { name: 'SECRET', exact: true }).click()
  await expect(strips).toHaveText(['SECRET', 'SECRET'])
  await expect(page.getByRole('menu')).toHaveCount(0)

  // The one at the bottom works as well, and its menu stays inside the window.
  await strips.last().click({ button: 'right' })
  await expect(page.getByRole('menuitemradio', { name: 'SECRET', exact: true })).toBeChecked()
  const menu = (await page.getByRole('menu').boundingBox())!
  expect(menu.y + menu.height).toBeLessThanOrEqual(await page.evaluate(() => innerHeight))
  await page.getByRole('menuitemradio', { name: 'Something else', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Classification' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+z')
  await expect(strips).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED'])
})

test('files of a classified drawing have the classification in their name', async ({ app, page, folder }) => {
  const title = page.locator('.document-name')
  const files = async (ending: string) => (await readdir(folder)).filter((name) => name.endsWith(ending)).sort()
  const mark = async (name: string) => {
    await page.locator('.marking-strip').first().click({ button: 'right' })
    await page.getByRole('menuitemradio', { name, exact: true }).click()
  }
  /** Types a name in the next Save window, and remembers the one that was offered. */
  const type = (name: string) =>
    app.evaluate(({ dialog }, path) => {
      dialog.showSaveDialog = async (...args: unknown[]) => {
        Object.assign(globalThis, { offered: (args.at(-1) as { defaultPath: string }).defaultPath })
        return { canceled: false, filePath: path }
      }
    }, join(folder, name))
  const offered = async () => basename(await app.evaluate(() => (globalThis as unknown as { offered: string }).offered))
  const exportPicture = async () => {
    await page.locator('.canvas').press('Control+e')
    await page.getByRole('radio', { name: /^PNG/ }).check()
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Export or print' })).toHaveCount(0)
  }
  await draw(page, 'Rectangle', [350, 250], [500, 350])
  await mark('SECRET')
  await type('Site layout.drva')
  await page.locator('.canvas').press('Control+s')
  await expect(title).toContainText('Site layout (SECRET)')
  expect(await offered()).toBe('Untitled (SECRET).drva')
  expect(await files('.drva')).toEqual(['Site layout (SECRET).drva'])

  // Another classification takes its place the next time it's saved.
  await mark('CUI')
  await page.locator('.canvas').press('Control+s')
  await expect(title).toContainText('Site layout (CUI)')
  expect(await files('.drva')).toEqual(['Site layout (CUI).drva'])

  // Never replaces the file that already has the name.
  await type('Picture.png')
  await exportPicture()
  expect(await offered()).toBe('Site layout (CUI).png')
  await exportPicture()
  await expect.poll(() => files('.png')).toEqual(['Picture (CUI) (2).png', 'Picture (CUI).png'])

  // Unclassified drawings don't need it, but a name isn't changed to take it out.
  await mark('UNCLASSIFIED')
  await page.locator('.canvas').press('Control+s')
  await expect(page.getByRole('status')).toHaveText('Saved')
  expect(await files('.drva')).toEqual(['Site layout (CUI).drva'])
  await type('Plain.png')
  await exportPicture()
  await expect.poll(() => files('.png')).toContain('Plain.png')
})
