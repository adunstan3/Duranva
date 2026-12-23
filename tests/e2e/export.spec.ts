import { copyFile, mkdir, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { at, draw, showTools } from './canvas'
import { chooseFile, expect, test } from './fixtures'

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Export or print' })

async function addSlides(page: Page): Promise<void> {
  for (let i = 0; i < 2; i++) {
    await showTools(page)
    await page.getByRole('button', { name: 'Section', exact: true }).click()
    await page.getByRole('button', { name: 'Slide (16:9)' }).click()
    await draw(page, 'Rectangle', [450, 250], [650, 350])
    await page.mouse.dblclick(...(await at(page, 550, 300)))
    await page.keyboard.type(`Radar ${i + 1}`)
    await page.keyboard.press('Escape')
  }
  await page.keyboard.press('Escape')
}

test('exports a selection as a PNG of the right size', async ({ app, page, folder }, testInfo) => {
  await draw(page, 'Rectangle', [100, 100], [300, 200])
  await draw(page, 'Ellipse', [400, 100], [500, 200])
  await page.mouse.click(...(await at(page, 200, 150)))
  await page.getByRole('button', { name: 'File', exact: true }).click()
  await page.getByRole('button', { name: /^Export or print…/ }).click()
  await expect(dialog(page).getByAltText('Preview')).toBeVisible()

  const path = join(folder, 'shape.png')
  await chooseFile(app, path)
  await page.getByRole('button', { name: 'Export…' }).click()
  await expect(page.getByRole('note')).toContainText('shape.png')
  const png = await readFile(path)
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  // 200 × 100 with half its border on each side, at double size.
  // Twice the size, with a 14-pixel classification strip above and below.
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([404, 204 + 4 * 14])
  await copyFile(path, testInfo.outputPath('shape.png'))
})

test('exports pages as one PDF, or as separate files that replace nothing', async ({ app, page, folder }, testInfo) => {
  await addSlides(page)
  await page.keyboard.press('Control+e')
  await expect(dialog(page).getByLabel('All 2 sections')).toBeChecked()
  await dialog(page).getByLabel('PDF').check()
  await expect(dialog(page).getByAltText('Preview')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('dialog.png') })
  await chooseFile(app, join(folder, 'brief.pdf'))
  await page.getByRole('button', { name: 'Export…' }).click()
  await expect(page.getByRole('note')).toContainText('brief.pdf')
  await mkdir(testInfo.outputPath(), { recursive: true })
  await copyFile(join(folder, 'brief.pdf'), testInfo.outputPath('brief.pdf'))
  const pdf = (await readFile(join(folder, 'brief.pdf'))).toString('latin1')
  expect(pdf.startsWith('%PDF')).toBe(true)
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(2)
  // 1280 × 720 pixels is 960 × 540 points.
  expect(pdf).toMatch(/\/MediaBox\s*\[0 0 960(\.\d+)? 540(\.\d+)?\]/)

  await chooseFile(app, folder)
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Control+e')
    await dialog(page).getByLabel('SVG').check()
    await page.getByRole('button', { name: 'Export…' }).click()
    await expect(dialog(page)).toHaveCount(0)
  }
  const names = (await readdir(folder)).filter((name) => name.endsWith('.svg')).sort()
  expect(names).toEqual(
    ['Untitled - Section 1 (2).svg', 'Untitled - Section 1.svg', 'Untitled - Section 2 (2).svg', 'Untitled - Section 2.svg']
  )
  const svg = await readFile(join(folder, 'Untitled - Section 2.svg'), 'utf8')
  expect(svg).toContain('Radar 2')
  expect(svg).not.toContain('Radar 1')
  expect(svg).toContain('@font-face')
  expect(svg).not.toMatch(/blob:|data-element-id|section-edge|hit-area/)
})

test('sends pages to the printer', async ({ app, page }) => {
  await addSlides(page)
  // Stands in for the real print dialog, which must never open during tests.
  await app.evaluate(({ webContents }) => {
    const shared = globalThis as unknown as { printed: unknown }
    const prototype = Object.getPrototypeOf(webContents.getAllWebContents()[0]) as Electron.WebContents
    prototype.print = function (options, callback) {
      void this.executeJavaScript('document.querySelectorAll(".sheet").length').then((sheets) => {
        shared.printed = { landscape: options?.landscape, sheets }
        callback?.(true, '')
      })
    }
  })
  await page.keyboard.press('Control+p')
  await page.getByRole('button', { name: 'Print…' }).click()
  await expect(page.getByRole('note')).toHaveText('Sent to the printer.')
  expect(await app.evaluate(() => (globalThis as unknown as { printed: unknown }).printed)).toEqual({
    landscape: true,
    sheets: 2
  })
})
