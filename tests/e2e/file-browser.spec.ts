import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect } from './fixtures'
import { chooseFile } from './fixtures'
import { closeDialog, countIn, fileRow, goHome, invite, openTab, refresh, share, sharedIn, status, test } from './server'

/** What isn't in a folder, and the folders themselves. */
const atTop = (page: Page) => sharedIn(page).locator(':scope > ul .name b, :scope > .shared-folder > .file-row .name b').allTextContents()
const drawingsAtTop = (page: Page) => sharedIn(page).locator(':scope > ul .name b').allTextContents()
const foldersAtTop = (page: Page) => sharedIn(page).locator(':scope > .shared-folder > .file-row .name b').allTextContents()
const heading = (page: Page, name: string) => page.getByRole('group', { name: 'Sort files' }).getByRole('button', { name })
const names = (page: Page, region: string) => sharedIn(page).getByRole('region', { name: region, exact: true }).locator('.file-row .name b').allTextContents()
const rowOf = (page: Page, name: string) => page.locator('.file-row').filter({ has: page.locator('b', { hasText: new RegExp(`^${name}$`) }) }).first()
const bar = (page: Page) => page.getByRole('toolbar', { name: 'Files' })

async function newFolder(page: Page, name: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Folder name' }).fill(name)
  await page.keyboard.press('Enter')
  await expect(rowOf(page, name)).toBeVisible()
}

/** To the top, middle or bottom of another row. */
async function drag(page: Page, name: string, target: string, part: number): Promise<void> {
  const height = (await rowOf(page, target).boundingBox())!.height
  await rowOf(page, name).dragTo(rowOf(page, target), { targetPosition: { x: 200, y: height * part } })
}

async function create(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'New drawing' }).click()
  await share(page, name)
  await closeDialog(page)
  await goHome(page)
  await expect(rowOf(page, name)).toBeVisible()
}

test('a click selects a file, and a double click opens it', async ({ enter }, testInfo) => {
  const { page } = await enter('Alice Archer')
  await create(page, 'Radar plan')
  await fileRow(page, 'Radar plan').click()
  await expect(fileRow(page, 'Radar plan')).toHaveAttribute('aria-pressed', 'true')
  const selected = bar(page).getByRole('group', { name: 'Selected' })
  await expect(selected.getByRole('button')).toHaveText(['Open', 'Rename', 'Share', 'Download', 'Duplicate', 'Move', 'Delete'])
  await expect(rowOf(page, 'Radar plan').locator('.cell').first()).toHaveText('me')
  // Who and when belong together, without the time or this year.
  await expect(rowOf(page, 'Radar plan').locator('.cell').last()).toHaveText(new RegExp(`^Alice Archer · (?!.*(${new Date().getFullYear()}|:)).+$`))
  await page.screenshot({ path: testInfo.outputPath('selected.png') })
  await page.keyboard.press('Escape')
  await expect(selected).toHaveCount(0)

  await fileRow(page, 'Radar plan').click()
  await selected.getByRole('button', { name: 'Rename' }).click()
  await page.getByRole('textbox', { name: 'New name' }).fill('Radar plan, north')
  await page.keyboard.press('Enter')
  await expect(rowOf(page, 'Radar plan, north')).toBeVisible()

  await fileRow(page, 'Radar plan, north').click({ button: 'right' })
  await expect(page.getByRole('menuitem')).toHaveText(['Open', 'Rename', 'Share', 'Download', 'Duplicate', 'Move', 'Delete'])
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await expect(rowOf(page, 'Radar plan, north')).toHaveCount(0)
  await openTab(page, 'Deleted')
  await fileRow(page, 'Radar plan, north').click()
  await selected.getByRole('button', { name: 'Restore' }).click()
  await openTab(page, 'Home')
  // The keyboard does the same.
  await fileRow(page, 'Radar plan, north').press('Enter')
  await expect(status(page)).toHaveText('Saved')
})

test('files and folders go where they are dragged, also into each other', async ({ enter }, testInfo) => {
  test.slow()
  const { page } = await enter('Alice Archer')
  for (const name of ['One', 'Two', 'Three']) await create(page, name)
  for (const name of ['Alpha', 'Beta', 'Gamma']) {
    await page.getByRole('button', { name: 'New folder' }).click()
    await newFolder(page, name)
  }
  expect(await drawingsAtTop(page)).toEqual(['Three', 'Two', 'One'])
  await drag(page, 'One', 'Three', 0.1)
  await expect.poll(() => drawingsAtTop(page)).toEqual(['One', 'Three', 'Two'])
  await drag(page, 'Gamma', 'Alpha', 0.1)
  await expect.poll(() => foldersAtTop(page)).toEqual(['Gamma', 'Alpha', 'Beta'])

  // Into a folder, with a place between the others there.
  await drag(page, 'One', 'Alpha', 0.5)
  await expect.poll(() => names(page, 'Folder Alpha')).toEqual(['Alpha', 'One'])
  await expect(page.getByText('“One” is now in “Alpha”')).toBeVisible()
  await drag(page, 'Two', 'One', 0.9)
  await expect.poll(() => names(page, 'Folder Alpha')).toEqual(['Alpha', 'One', 'Two'])

  // A folder in a folder, but never in itself.
  await drag(page, 'Alpha', 'Beta', 0.5)
  await expect.poll(() => names(page, 'Folder Beta')).toEqual(['Beta', 'Alpha', 'One', 'Two'])
  await drag(page, 'Beta', 'Alpha', 0.5)
  expect(await names(page, 'Folder Beta')).toEqual(['Beta', 'Alpha', 'One', 'Two'])
  await page.screenshot({ path: testInfo.outputPath('nested.png') })

  // It stays that way, also without dragging.
  await refresh(page)
  await page.getByRole('button', { name: 'Close Alpha' }).click()
  expect(await names(page, 'Folder Beta')).toEqual(['Beta', 'Alpha'])
  await fileRow(page, 'Alpha').dblclick()
  await fileRow(page, 'Two').click()
  await bar(page).getByRole('button', { name: 'Move' }).click()
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveText(['Out of its folder', 'Beta', 'Gamma'])
  await page.getByRole('dialog').getByRole('button', { name: 'Gamma' }).click()
  await expect.poll(() => names(page, 'Folder Gamma')).toEqual(['Gamma', 'Two'])

  // While something in a folder is dragged, the bar has a place to take it out.
  const from = (await rowOf(page, 'One').boundingBox())!
  await page.mouse.move(from.x + 60, from.y + 15)
  await page.mouse.down()
  await page.mouse.move(from.x + 80, from.y + 5, { steps: 3 })
  const out = page.getByText('Drop here to take it out of its folder')
  const to = (await out.boundingBox())!
  await page.mouse.move(to.x + 200, to.y + 10, { steps: 5 })
  await page.screenshot({ path: testInfo.outputPath('taking-out.png') })
  await page.mouse.up()
  await expect.poll(() => drawingsAtTop(page)).toContain('One')
  await expect(out).toHaveCount(0)

  // Another order is only for looking. Dragging within it starts from what was on the screen.
  await heading(page, 'Name').click()
  await expect.poll(() => drawingsAtTop(page)).toEqual(['One', 'Three'])
  await drag(page, 'Three', 'One', 0.1)
  await expect.poll(() => drawingsAtTop(page)).toEqual(['Three', 'One'])
  await expect(heading(page, 'Name')).toHaveAttribute('aria-pressed', 'false')

  await fileRow(page, 'Gamma').click()
  await bar(page).getByRole('button', { name: 'New folder inside' }).click()
  await newFolder(page, 'Deep')
  await expect.poll(() => names(page, 'Folder Gamma')).toEqual(['Gamma', 'Deep', 'Two'])
})

test('the bar stays at the top, and finds files anywhere', async ({ enter }) => {
  const { page } = await enter('Alice Archer')
  await create(page, 'Harbor')
  await create(page, 'Mountain')
  await page.setViewportSize({ width: 1100, height: 420 }).catch(() => {})
  const before = (await bar(page).boundingBox())!
  await page.getByRole('main', { name: 'Home' }).evaluate((home) => home.scrollTo(0, 10_000))
  expect((await bar(page).boundingBox())!.y).toBe(before.y)
  await page.getByRole('searchbox', { name: 'Find a file' }).fill('harb alice')
  await expect(page.getByRole('region', { name: 'Found files' }).locator('.file-row')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(rowOf(page, 'Mountain')).toBeVisible()
})

test('the bar grows for what is selected, without breaking a double click', async ({ enter }) => {
  const { page } = await enter('Alice Archer')
  await create(page, 'First')
  await create(page, 'Second')
  const height = async () => (await bar(page).boundingBox())!.height
  const before = await height()
  const { x, y } = (await rowOf(page, 'Second').boundingBox())!
  await page.mouse.click(x + 200, y + 5)
  await expect.poll(height).toBeGreaterThan(before + 20)
  // Off it again.
  await page.getByRole('main', { name: 'Home' }).click({ position: { x: 5, y: 500 } })
  await expect.poll(height).toBe(before)
  // The row moves down after the first click, so the second one lands above it.
  await page.waitForTimeout(600)
  await page.mouse.dblclick(x + 200, y + 5, { delay: 60 })
  await expect(status(page)).toHaveText('Saved')
  await expect(page.locator('.document-name')).toContainText('Second')
})

test('places, columns, owners and downloads', async ({ enter, folder }, testInfo) => {
  test.slow()
  const [alice, bob] = await Promise.all([enter('Alice Archer'), enter('Bob Baker')])
  await alice.page.getByRole('button', { name: 'New drawing' }).click()
  await share(alice.page, 'From Alice')
  await invite(alice.page, 'Bob Baker', 'viewer')
  await closeDialog(alice.page)
  const { app, page } = bob
  await create(page, 'Another')
  await create(page, 'Zebra')
  await expect(page.getByRole('tab')).toHaveText(['Home', 'Shared with me', 'Local files', 'Deleted'])
  await expect.poll(() => atTop(page)).toHaveLength(3)

  await heading(page, 'Name').click()
  await expect.poll(() => atTop(page)).toEqual(['Another', 'From Alice', 'Zebra'])
  await heading(page, 'Name').click()
  await expect.poll(() => atTop(page)).toEqual(['Zebra', 'From Alice', 'Another'])
  await heading(page, 'Owner').click()
  await expect.poll(() => atTop(page)).toEqual(['Another', 'Zebra', 'From Alice'])
  await expect(rowOf(page, 'From Alice').locator('.cell').first()).toHaveText('Alice Archer')
  await heading(page, 'Last changed').click()
  await expect.poll(() => atTop(page)).toEqual(['Zebra', 'Another', 'From Alice'])
  await page.screenshot({ path: testInfo.outputPath('places.png') })

  // Folders are sorted along with the files.
  await page.getByRole('button', { name: 'New folder' }).click()
  await newFolder(page, 'Middle')
  await heading(page, 'Name').click()
  await expect.poll(() => atTop(page)).toEqual(['Another', 'From Alice', 'Middle', 'Zebra'])
  await page.screenshot({ path: testInfo.outputPath('mixed.png') })
  // One's own come first, or last the other way around.
  await heading(page, 'Owner').click()
  await expect.poll(() => atTop(page)).toEqual(['Another', 'Middle', 'Zebra', 'From Alice'])
  await heading(page, 'Owner').click()
  await expect.poll(() => atTop(page)).toEqual(['From Alice', 'Another', 'Middle', 'Zebra'])
  // It stays that way after a restart.
  await page.reload()
  await expect.poll(() => atTop(page)).toEqual(['From Alice', 'Another', 'Middle', 'Zebra'])
  // Without sorting, folders are on top.
  await heading(page, 'Owner').click()
  await expect.poll(async () => (await atTop(page))[0]).toBe('Middle')
  await heading(page, 'Last changed').click()

  await openTab(page, 'Shared with me')
  await expect.poll(() => atTop(page)).toEqual(['From Alice'])
  // Someone who can only look may still take a copy.
  await fileRow(page, 'From Alice').click()
  const copy = join(folder, 'copy.drva')
  await chooseFile(app, copy)
  await bar(page).getByRole('button', { name: 'Download' }).click()
  await expect(page.getByText('A copy is now in the file “copy”.')).toBeVisible()
  expect(await countIn(copy)).toBe(0)
  await openTab(page, 'Local files')
  await expect(rowOf(page, 'copy')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('local.png') })
  await fileRow(page, 'copy').click()
  await bar(page).getByRole('button', { name: 'Duplicate' }).click()
  await expect(rowOf(page, 'copy copy')).toBeVisible()
  expect(await countIn(join(folder, 'copy copy.drva'))).toBe(0)
  // Back from a drawing, it's still the same place.
  await fileRow(page, 'copy').dblclick()
  await expect(status(page)).toHaveText('Saved')
  await goHome(page)
  await expect(page.getByRole('tab', { name: 'Local files' })).toHaveAttribute('aria-selected', 'true')
})

test('does things to several files at once', async ({ enter, folder }, testInfo) => {
  test.slow()
  const { app, page } = await enter('Alice Archer')
  for (const name of ['One', 'Two', 'Three', 'Four']) await create(page, name)
  await page.getByRole('button', { name: 'New folder' }).click()
  await newFolder(page, 'Alpha')
  await heading(page, 'Name').click()
  await expect.poll(() => atTop(page)).toEqual(['Alpha', 'Four', 'One', 'Three', 'Two'])
  const selected = bar(page).getByRole('group', { name: 'Selected' })
  const act = (name: string) => selected.getByRole('button', { name }).click()

  await fileRow(page, 'Four').click()
  await expect(selected).toContainText('1 selected')
  await fileRow(page, 'Three').click({ modifiers: ['Shift'] })
  await expect(selected.getByRole('status')).toHaveText('3 selected')
  await expect(selected.getByRole('button')).toHaveText(['Share', 'Download', 'Duplicate', 'Move', 'Delete'])
  await fileRow(page, 'One').click({ modifiers: ['Control'] })
  await expect(selected.getByRole('status')).toHaveText('2 selected')
  await page.screenshot({ path: testInfo.outputPath('several.png') })

  // Everyone gets both, and nobody loses anything.
  await act('Share')
  const dialog = page.getByRole('dialog', { name: 'Share 2 items' })
  await dialog.getByRole('textbox', { name: 'Find people' }).fill('Bob')
  await dialog.getByRole('button', { name: 'Share with Bob Baker' }).click()
  await expect(dialog).toContainText('Bob Baker can now edit all 2.')
  await dialog.getByRole('combobox').selectOption('viewer')
  await dialog.getByRole('textbox', { name: 'Find people' }).fill('Bob')
  await dialog.getByRole('button', { name: 'Share with Bob Baker' }).click()
  await expect(dialog).toContainText('Bob Baker can already look at all 2.')
  await page.screenshot({ path: testInfo.outputPath('sharing.png') })
  await closeDialog(page)
  const bob = await enter('Bob Baker')
  await expect(rowOf(bob.page, 'Four')).toBeVisible()
  await expect(rowOf(bob.page, 'Three')).toBeVisible()
  await expect(rowOf(bob.page, 'One')).toHaveCount(0)
  await expect(sharedIn(bob.page)).not.toContainText('View only')

  await chooseFile(app, folder)
  await act('Download')
  await expect(page.getByText('2 copies are now in')).toBeVisible()
  expect((await readdir(folder)).filter((name) => name.endsWith('.drva')).sort()).toEqual(['Four.drva', 'Three.drva'])

  await act('Duplicate')
  await expect.poll(() => drawingsAtTop(page)).toEqual(['Four', 'Four copy', 'One', 'Three', 'Three copy', 'Two'])

  // Dragging one of them takes the others along.
  await drag(page, 'Three', 'Alpha', 0.5)
  await expect(page.getByText('2 items are now in “Alpha”')).toBeVisible()
  await expect.poll(() => names(page, 'Folder Alpha')).toEqual(['Alpha', 'Four', 'Three'])

  // A folder goes after what's in it.
  await fileRow(page, 'Alpha').click()
  await fileRow(page, 'Three').click({ modifiers: ['Shift'] })
  await expect(selected.getByRole('status')).toHaveText('3 selected')
  await expect(selected.getByRole('button')).toHaveText(['Share', 'Move', 'Delete'])
  // The menu is about all of them as well.
  await fileRow(page, 'Four').click({ button: 'right' })
  await expect(page.getByRole('menuitem')).toHaveText(['Share', 'Move', 'Delete'])
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await expect.poll(() => atTop(page)).toEqual(['Four copy', 'One', 'Three copy', 'Two'])
  await openTab(page, 'Deleted')
  await fileRow(page, 'Four').click()
  await fileRow(page, 'Three').click({ modifiers: ['Shift'] })
  await act('Restore')
  await openTab(page, 'Home')
  await expect.poll(() => drawingsAtTop(page)).toEqual(['Four', 'Four copy', 'One', 'Three', 'Three copy', 'Two'])
})
