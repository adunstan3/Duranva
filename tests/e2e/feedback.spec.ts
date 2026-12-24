import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { draw, shapes } from './canvas'
import { chooseFile, expect, test } from './fixtures'

test('saves a report without the picture or drawing unless they are ticked', async ({ app, page, folder }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await page.evaluate((home) => console.error(`Test problem in ${home}\\plan.drva`), homedir())
  const save = async (name: string) => {
    await chooseFile(app, join(folder, name))
    await page.getByRole('button', { name: 'Save report', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    return unzipSync(await readFile(join(folder, name)))
  }
  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'Report a problem', exact: true }).click()
  await page.getByLabel('What happened').fill('The line vanished')
  const plain = await save('plain.zip')
  expect(Object.keys(plain)).toEqual(['report.txt', 'log.txt'])
  expect(strFromU8(plain['report.txt']!)).toContain('The line vanished')
  expect(strFromU8(plain['log.txt']!)).toContain('Test problem in ~\\plan.drva')
  expect(strFromU8(plain['log.txt']!)).not.toContain(homedir())

  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'Report a problem', exact: true }).click()
  await page.getByLabel('Add this picture of the window').check()
  await page.getByLabel('Add this drawing').check()
  await page.screenshot({ path: testInfo.outputPath('feedback.png') })
  expect(Object.keys(await save('full.zip'))).toEqual(['report.txt', 'log.txt', 'window.png', 'drawing.drva'])
})

test('a crash in the interface keeps the drawing and can be reported', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await page.evaluate(() => {
    const original = HTMLDialogElement.prototype.showModal
    HTMLDialogElement.prototype.showModal = () => {
      HTMLDialogElement.prototype.showModal = original
      throw new Error('Pretend crash')
    }
  })
  await page.locator('.canvas').press('Control+e')
  await expect(page.getByText('Something went wrong')).toBeVisible()
  await page.getByRole('button', { name: 'Report a problem', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Report a problem' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.screenshot({ path: testInfo.outputPath('crash.png') })
  await page.getByRole('button', { name: 'Start again' }).click()
  await page.getByRole('button', { name: /Untitled/ }).dblclick()
  await expect(shapes(page)).toHaveCount(1)
})

test('loads the page again when it is gone altogether', async ({ app, page }) => {
  await draw(page, 'Rectangle', [250, 200], [350, 260])
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  const back = app.evaluate(({ BrowserWindow }) => {
    const { webContents } = BrowserWindow.getAllWindows()[0]!
    return new Promise<void>((resolve) => {
      webContents.once('did-finish-load', () => resolve())
      webContents.forcefullyCrashRenderer()
    })
  })
  await back
  const drafts = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]!.webContents.executeJavaScript('new Promise((r) => setTimeout(() => r(document.body.innerText), 1000))')
  )
  expect(drafts).toContain('Untitled')
})
