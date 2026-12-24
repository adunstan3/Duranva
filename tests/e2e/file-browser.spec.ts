import type { Page } from '@playwright/test'
import { expect } from './fixtures'
import { closeDialog, fileRow, goHome, refresh, share, sharedIn, status, test } from './server'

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
  const selected = bar(page).getByRole('group', { name: 'Selected: Radar plan' })
  await expect(selected.getByRole('button')).toHaveText(['×', 'Open', 'Rename', 'People', 'Move', 'Delete'])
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
  await expect(page.getByRole('menuitem')).toHaveText(['Open', 'Rename', 'People', 'Move', 'Delete'])
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await expect(rowOf(page, 'Radar plan, north')).toHaveCount(0)
  await page.getByText('Deleted (1)').click()
  await page.getByRole('button', { name: 'Restore Radar plan, north' }).click()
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
  expect(await names(page, 'Your drawings')).toEqual(['Three', 'Two', 'One'])
  await drag(page, 'One', 'Three', 0.1)
  await expect.poll(() => names(page, 'Your drawings')).toEqual(['One', 'Three', 'Two'])
  await drag(page, 'Gamma', 'Alpha', 0.1)
  await expect.poll(() => names(page, 'Folders')).toEqual(['Gamma', 'Alpha', 'Beta'])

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
  await expect.poll(() => names(page, 'Your drawings')).toContain('One')
  await expect(out).toHaveCount(0)

  // Another order is only for looking. Dragging within it starts from what was on the screen.
  await page.getByRole('combobox', { name: 'Sort files' }).selectOption('By name')
  await expect.poll(() => names(page, 'Your drawings')).toEqual(['One', 'Three'])
  await drag(page, 'Three', 'One', 0.1)
  await expect.poll(() => names(page, 'Your drawings')).toEqual(['Three', 'One'])
  await expect(page.getByRole('combobox', { name: 'Sort files' })).toHaveValue('mine')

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
