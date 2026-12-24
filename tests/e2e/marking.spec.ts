import { readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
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
  await expect(page.getByRole('menuitemradio')).toHaveText([/UNCLASSIFIED/, /CUI/, /SECRET$/, /SECRET\/\/REL TO USA, FVEY/, /TOP SECRET/, /Something else/])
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
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(strips).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED'])
})

test('files of a classified drawing have the classification in their name', async ({ app, page, folder }, testInfo) => {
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

  // Another classification takes its place, without having to save.
  await mark('SECRET//REL TO USA, FVEY')
  await expect(title).toContainText('Site layout (SECRET-REL TO USA, FVEY)')
  expect(await files('.drva')).toEqual(['Site layout (SECRET-REL TO USA, FVEY).drva'])
  await mark('SECRET')
  await expect(title).toContainText('Site layout (SECRET)')

  // Never replaces the file that already has the name.
  await type('Picture.png')
  await exportPicture()
  expect(await offered()).toBe('Site layout (SECRET).png')
  await exportPicture()
  await expect.poll(() => files('.png')).toEqual(['Picture (SECRET) (2).png', 'Picture (SECRET).png'])

  // A saved version that is higher has to go first.
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Version history', exact: true }).click()
  await page.getByLabel('Version name').fill('Sent to range')
  await page.getByRole('button', { name: 'Save version' }).click()
  await page.keyboard.press('Escape')
  await mark('CUI')
  const question = page.getByRole('dialog', { name: 'Delete a saved version?' })
  await expect(question).toContainText('Sent to range')
  await page.screenshot({ path: testInfo.outputPath('lowering.png') })
  await question.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.locator('.marking-strip').first()).toHaveText('SECRET')
  await mark('CUI')
  await question.getByRole('button', { name: 'Delete it and mark as CUI' }).click()

  // Up to CUI, names don't need it.
  await expect(title).toHaveText(/Site layout(?! \()/)
  await expect.poll(() => files('.drva')).toEqual(['Site layout.drva'])
  await type('Plain.png')
  await exportPicture()
  await expect.poll(() => files('.png')).toContain('Plain.png')
})

test('exports can leave the banners out, but have them unless asked', async ({ app, page, folder }, testInfo) => {
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  await draw(page, 'Rectangle', [350, 250], [500, 350])
  await page.locator('.marking-strip').first().click({ button: 'right' })
  await page.getByRole('menuitemradio', { name: 'SECRET', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Export or print' })
  const banners = dialog.getByRole('checkbox', { name: 'Classification banners' })
  const exportAs = async (format: RegExp, file: string, source: RegExp, withBanners: boolean) => {
    await chooseFile(app, join(folder, file))
    await page.locator('.canvas').press('Control+e')
    // On again every time.
    await expect(banners).toBeChecked()
    await dialog.getByRole('radio', { name: source }).check()
    await dialog.getByRole('radio', { name: format }).check()
    const preview = dialog.getByAltText('Preview')
    await expect(preview).toBeVisible()
    const before = await preview.getAttribute('src')
    await banners.setChecked(withBanners)
    if (!withBanners) await expect(preview).not.toHaveAttribute('src', before!)
    if (file === 'plain.svg') await page.screenshot({ path: testInfo.outputPath('no-banners.png') })
    await dialog.getByRole('button', { name: 'Export', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    // The name still says what it is.
    return readFile(join(folder, file.replace('.', ' (SECRET).')))
  }
  const slide = async (file: string, withBanners: boolean) =>
    strFromU8(unzipSync(await exportAs(/^PowerPoint/, file, /The section/, withBanners))['ppt/slides/slide1.xml']!)

  expect((await exportAs(/^SVG/, 'plain.svg', /The section/, false)).toString()).not.toContain('SECRET')
  expect((await exportAs(/^SVG/, 'marked.svg', /The section/, true)).toString().match(/>SECRET</g)).toHaveLength(2)
  expect(await slide('plain.pptx', false)).not.toContain('SECRET')
  expect(await slide('marked.pptx', true)).toContain('SECRET')

  // A picture of a selection has no empty room where they would be.
  const [plain, marked] = [await exportAs(/^PNG/, 'plain.png', /Selection/, false), await exportAs(/^PNG/, 'marked.png', /Selection/, true)]
  const size = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)] as const
  expect(size(plain)[0] / size(plain)[1]).toBeCloseTo(1.5, 1)
  expect(size(marked)[0]).toBe(size(plain)[0])
  expect(size(marked)[1]).toBeGreaterThanOrEqual(size(plain)[1] + 4 * 14)

  // A section is the same size either way.
  for (const source of [/The section/, /Whole canvas/]) {
    for (const withBanners of [true, false]) {
      const file = `${source.source} ${withBanners}.png`
      expect(size(await exportAs(/^PNG/, file, source, withBanners))).toEqual([2560, 1440])
    }
  }
  await expect(page.locator('.marking-strip')).toHaveText(['SECRET', 'SECRET'])
})

test('a section keeps the size it was dragged to, with its banners inside', async ({ page }, testInfo) => {
  await draw(page, 'Section', [300, 200], [700, 425])
  const bands = page.locator('.canvas .marking rect')
  await expect(bands).toHaveCount(2)
  const edge = (await page.locator('.canvas [data-element-id] rect').first().boundingBox())!
  const [top, bottom] = [(await bands.first().boundingBox())!, (await bands.last().boundingBox())!]
  expect(edge.width).toBeCloseTo(400, 0)
  expect(edge.height).toBeCloseTo(225, 0)
  expect(top.y).toBeCloseTo(edge.y, 0)
  expect(bottom.y + bottom.height).toBeCloseTo(edge.y + edge.height, 0)
  expect(top.width).toBeCloseTo(edge.width, 0)
  await page.screenshot({ path: testInfo.outputPath('dragged.png') })
})

test('custom classifications are red, are kept for other drawings, and can be put in order', async ({ page }, testInfo) => {
  const strips = page.locator('.marking-strip')
  const items = page.getByRole('menuitemradio')
  const item = (name: string) => page.getByRole('menuitemradio', { name, exact: true })
  const openMenu = () => strips.first().click({ button: 'right' })
  const dialog = page.getByRole('dialog', { name: 'Classification' })
  const add = async (text: string) => {
    await openMenu()
    await item('Something else').click()
    await expect(dialog.getByLabel('Marking colour')).toHaveValue('#c8102e')
    await dialog.getByRole('textbox', { name: 'Marking', exact: true }).fill(text)
    if (text === 'BRAVO') await page.screenshot({ path: testInfo.outputPath('adding.png') })
    await dialog.getByRole('button', { name: 'Apply' }).click()
    await expect(strips).toHaveText([text, text])
  }
  await openMenu()
  await item('SECRET//REL TO USA, FVEY').click()
  await expect(strips.first()).toHaveCSS('background-color', 'rgb(200, 16, 46)')
  await add('ALPHA')
  await add('BRAVO')

  // Typed in capitals, with the cursor staying where it is.
  await openMenu()
  await item('Something else').click()
  const words = dialog.getByRole('textbox', { name: 'Marking', exact: true })
  await words.pressSequentially('company use')
  for (let i = 0; i < 3; i++) await words.press('ArrowLeft')
  await words.pressSequentially('only ')
  await expect(words).toHaveValue('COMPANY ONLY USE')
  await dialog.getByRole('button', { name: 'Apply' }).click()
  await openMenu()
  await expect(item('COMPANY ONLY USE')).toBeChecked()
  await page.getByRole('menuitem', { name: 'Remove COMPANY ONLY USE from the menu' }).click()
  await page.keyboard.press('Escape')

  // The greyed-out one can't be typed instead.
  await openMenu()
  await item('Something else').click()
  await dialog.getByRole('textbox', { name: 'Marking', exact: true }).fill('top secret')
  await expect(dialog.getByRole('button', { name: 'Apply' })).toBeDisabled()
  await page.keyboard.press('Escape')

  await page.reload()
  await page.getByRole('button', { name: 'New drawing' }).click()
  await expect(strips).toHaveText(['UNCLASSIFIED', 'UNCLASSIFIED'])
  await openMenu()
  const [provided, end] = [[/UNCLASSIFIED/, /CUI/, /SECRET$/, /FVEY/], [/TOP SECRET/, /Something else/]]
  await expect(items).toHaveText([...provided, /ALPHA/, /BRAVO/, ...end])
  await item('BRAVO').dragTo(item('ALPHA'), { targetPosition: { x: 60, y: 4 } })
  await expect(items).toHaveText([...provided, /BRAVO/, /ALPHA/, ...end])
  await page.screenshot({ path: testInfo.outputPath('ordered.png') })
  // The provided ones can't be dragged.
  await item('CUI').dragTo(item('ALPHA'))
  await expect(items).toHaveText([...provided, /BRAVO/, /ALPHA/, ...end])
  await item('BRAVO').press('Alt+ArrowUp')
  await expect(items).toHaveText([/UNCLASSIFIED/, /CUI/, /SECRET$/, /BRAVO/, /FVEY/, /ALPHA/, ...end])
  await page.getByRole('menuitem', { name: 'Remove BRAVO from the menu' }).click()
  await expect(items).toHaveText([...provided, /ALPHA/, ...end])
})
