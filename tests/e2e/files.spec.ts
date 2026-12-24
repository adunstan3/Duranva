import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { at, draw, expectBox, shapes } from './canvas'
import { chooseFile, expect, firstPage, kill, test } from './fixtures'

const status = (page: Page) => page.getByRole('status')

test('saves to one file, autosaves, and opens it again from the recent list', async ({ app, page, folder }, testInfo) => {
  const path = join(folder, 'Radar plan.drva')
  await draw(page, 'Rectangle', [100, 100], [300, 200])
  await page.mouse.dblclick(...(await at(page, 200, 150)))
  await page.keyboard.type('Site A')
  await page.keyboard.press('Escape')

  await chooseFile(app, path.replace('.drva', ''))
  await page.keyboard.press('Control+s')
  await expect(page.getByText('Radar plan')).toBeVisible()
  expect((await readFile(path)).subarray(0, 2).toString()).toBe('PK')

  // From now on it saves by itself, with nothing left lying around.
  await draw(page, 'Ellipse', [400, 100], [500, 200])
  await expect(status(page)).toHaveText('Saved')
  expect((await readdir(folder)).filter((name) => name !== 'profile')).toEqual(['Radar plan.drva'])
  expect(await readdir(join(folder, 'profile', 'drafts')).catch(() => [])).toEqual([])

  await page.getByRole('button', { name: 'Your files' }).click()
  await page.getByRole('button', { name: /Radar plan/ }).waitFor()
  await page.screenshot({ path: testInfo.outputPath('home.png') })
  await page.getByRole('button', { name: /Radar plan/ }).dblclick()
  await expect(shapes(page)).toHaveCount(2)
  await expect(page.locator('tspan')).toHaveText('Site A')
  // Opening a drawing can't be undone.
  await page.keyboard.press('Control+z')
  await expect(shapes(page)).toHaveCount(2)
})

test('cancelling a save keeps the draft', async ({ app, page }) => {
  await draw(page, 'Rectangle', [100, 100], [300, 200])
  await chooseFile(app, null)
  await page.keyboard.press('Control+s')
  await expect(page.getByText('Untitled draft')).toBeVisible()
  await expect(status(page)).toHaveText('Saved')
  await expect(shapes(page)).toHaveCount(1)
})

test('recovers an unsaved drawing after a crash', async ({ app, page, launch }) => {
  await draw(page, 'Polygon', [100, 100], [300, 200])
  await expect(status(page)).toHaveText('Saved')
  await kill(app)

  const next = await firstPage(await launch())
  await next.getByRole('region', { name: 'Drafts' }).getByRole('button', { name: /Untitled/ }).dblclick()
  await expectBox(shapes(next).first(), { x: 100, y: 100, width: 200, height: 100 })
})

test('saves the last change when the window is closed straight away', async ({ app, page, launch }) => {
  await draw(page, 'Polygon', [100, 100], [300, 200])
  const closed = app.waitForEvent('close')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close())
  await closed
  const next = await firstPage(await launch())
  await next.getByRole('region', { name: 'Drafts' }).getByRole('button', { name: /Untitled/ }).dblclick()
  await expect(shapes(next)).toHaveCount(1)
})

test('never overwrites a file that someone else has changed', async ({ app, page, folder }) => {
  const path = join(folder, 'Shared.drva')
  await draw(page, 'Rectangle', [100, 100], [300, 200])
  await chooseFile(app, path)
  await page.keyboard.press('Control+s')
  await expect(status(page)).toHaveText('Saved')

  await writeFile(path, 'their version')
  await draw(page, 'Ellipse', [400, 100], [500, 200])
  await expect(page.getByRole('alert')).toContainText('Someone else changed this file')
  expect(await readFile(path, 'utf8')).toBe('their version')

  await chooseFile(app, join(folder, 'Mine.drva'))
  await page.getByRole('button', { name: /as a copy/ }).click()
  await expect(page.getByText('Mine', { exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await readFile(path, 'utf8')).toBe('their version')
})

test('explains a damaged file and keeps the open drawing', async ({ app, page, folder }) => {
  const path = join(folder, 'Broken.drva')
  await writeFile(path, 'not a drawing')
  await draw(page, 'Rectangle', [100, 100], [300, 200])
  await chooseFile(app, path)
  await page.keyboard.press('Control+o')
  await expect(page.getByRole('alert')).toContainText('the file is damaged')
  await expect(shapes(page)).toHaveCount(1)
})

test('opens a file passed by Windows, and one passed while running', async ({ app, page, folder, launch }) => {
  const path = join(folder, 'Launch me.drva')
  await draw(page, 'Rectangle', [100, 100], [300, 200])
  await chooseFile(app, path)
  await page.keyboard.press('Control+s')
  await expect(status(page)).toHaveText('Saved')
  await page.getByRole('button', { name: 'Your files' }).click()

  await app.evaluate(({ app }, path) => void app.emit('second-instance', {}, ['duranva.exe', path]), path)
  await expect(shapes(page)).toHaveCount(1)
  await kill(app)

  const next = await firstPage(await launch(path))
  await expect(next.getByText('Launch me')).toBeVisible()
  await expect(shapes(next)).toHaveCount(1)
})

test('the page cannot reach files the user has not chosen', async ({ page, folder }) => {
  const secret = join(folder, 'secret.drva')
  await writeFile(secret, 'private')
  const results = await page.evaluate(
    async (path) => [
      await window.duranva.openFile(path),
      await window.duranva.saveFile({ path, suggestedName: 'x', data: new Uint8Array([1]) }),
      await window.duranva.duplicateFile(path),
      await window.duranva.readDraft('../../secret').catch(() => 'refused')
    ],
    secret
  )
  expect(results).toEqual([
    expect.objectContaining({ status: 'failed' }),
    expect.objectContaining({ status: 'failed' }),
    expect.objectContaining({ status: 'failed' }),
    'refused'
  ])
  expect(await readFile(secret, 'utf8')).toBe('private')
})

test('renames the file by double-clicking the title', async ({ app, page, folder }, testInfo) => {
  const files = async () => (await readdir(folder)).filter((name) => name.endsWith('.drva')).sort()
  const title = page.locator('.document-name')
  const rename = async (name: string, key = 'Enter') => {
    await title.dblclick()
    await expect(page.getByLabel('File name')).toBeFocused()
    await page.keyboard.type(name)
    await page.keyboard.press(key)
  }
  await draw(page, 'Rectangle', [100, 100], [300, 200])
  // A draft has no file yet, so this asks where to put it.
  await chooseFile(app, join(folder, 'First name.drva'))
  await rename('First name')
  await expect(title).toHaveText('First name')
  expect(await files()).toEqual(['First name.drva'])

  await draw(page, 'Ellipse', [400, 100], [500, 200])
  await rename('Relay plan')
  await expect(title).toHaveText('Relay plan')
  expect(await files()).toEqual(['Relay plan.drva'])
  await rename('relay Plan')
  await expect(title).toHaveText('relay Plan')
  await rename('Never mind', 'Escape')
  await expect(title).toHaveText('relay Plan')

  await writeFile(join(folder, 'Taken.drva'), 'something else')
  await rename('Taken')
  await expect(page.getByRole('alert')).toContainText('already a file with that name')
  expect(await readFile(join(folder, 'Taken.drva'), 'utf8')).toBe('something else')
  await rename('Up/down')
  await expect(page.getByRole('alert')).toContainText("can't contain")
  await title.dblclick()
  await page.screenshot({ path: testInfo.outputPath('rename.png') })
  await page.keyboard.press('Escape')

  // It keeps saving to the renamed file, which is also in the recent list.
  await draw(page, 'Ellipse', [400, 300], [500, 400])
  await expect(status(page)).toHaveText('Saved')
  expect(await files()).toEqual(['Taken.drva', 'relay Plan.drva'])
  await page.getByRole('button', { name: 'Your files' }).click()
  await page.getByRole('button', { name: /relay Plan/ }).dblclick()
  await expect(shapes(page)).toHaveCount(3)
})

test('shows nothing about sharing without a server', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Your files' }).click()
  await expect(page.getByRole('region', { name: 'Local files' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Shared drawings' })).toHaveCount(0)
  await expect(page.getByRole('tab')).toHaveCount(0)
})
