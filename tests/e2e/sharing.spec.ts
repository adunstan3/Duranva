import { join } from 'node:path'
import type { ElectronApplication, Locator, Page } from '@playwright/test'
import { draw, shapes } from './canvas'
import { chooseFile, expect, kill } from './fixtures'
import { closeDialog, countIn, fileRow, goHome, invite, openShared, openTab, refresh, share, sharedIn, status, test } from './server'

/** Both have the same drawing open, with one rectangle in it. */
async function together(enter: (person: string) => Promise<{ app: ElectronApplication; page: Page }>, role = 'editor') {
  const [alice, bob] = await Promise.all([enter('Alice Archer'), enter('Bob Baker')])
  await alice.page.getByRole('button', { name: 'New drawing' }).click()
  await draw(alice.page, 'Rectangle', [200, 200], [300, 300])
  await share(alice.page, 'Radar plan')
  await invite(alice.page, 'Bob Baker', role)
  await closeDialog(alice.page)
  await refresh(bob.page)
  await openShared(bob.page, 'Radar plan')
  await expect(shapes(bob.page)).toHaveCount(1)
  await expect(alice.page.getByRole('list', { name: 'Also here' })).toContainText('BB')
  return { alice, bob }
}

test('two people work on a drawing at the same time', async ({ enter }, testInfo) => {
  const { alice, bob } = await together(enter)
  await draw(bob.page, 'Ellipse', [400, 200], [500, 300])
  await expect(shapes(alice.page)).toHaveCount(2)
  await draw(alice.page, 'Rectangle', [200, 400], [300, 500])
  await expect(shapes(bob.page)).toHaveCount(3)
  await expect(status(alice.page)).toHaveText('Saved')

  // Each sees where the other is, and what they've selected.
  await expect(alice.page.locator('[data-person=bob] .their-cursor')).toContainText('Bob')
  await expect(alice.page.locator('[data-person=bob] .their-selection')).toHaveCount(1)
  await alice.page.screenshot({ path: testInfo.outputPath('together.png') })

  // Undo leaves the other person's work alone.
  await bob.page.keyboard.press('Control+z')
  await expect(shapes(alice.page)).toHaveCount(2)
  await expect(shapes(bob.page)).toHaveCount(2)
  await bob.page.keyboard.press('Control+z')
  await expect(shapes(bob.page)).toHaveCount(2)
  await alice.page.keyboard.press('Control+z')
  await expect(shapes(bob.page)).toHaveCount(1)

  await goHome(bob.page)
  await expect(alice.page.getByRole('list', { name: 'Also here' })).toHaveCount(0)
  await openShared(bob.page, 'Radar plan')
  await expect(shapes(bob.page)).toHaveCount(1)
})

test("someone else's outline follows what is dragged", async ({ enter }, testInfo) => {
  const { alice, bob } = await together(enter)
  // Both have the same shape selected.
  await shapes(bob.page).first().click()
  const outline = alice.page.locator('[data-person=bob] .their-selection')
  await expect(outline).toHaveCount(1)
  const shape = shapes(alice.page).first()
  const distance = async () => {
    const [mine, theirs] = [(await shape.boundingBox())!, (await outline.boundingBox())!]
    return Math.max(Math.abs(mine.x - theirs.x), Math.abs(mine.y - theirs.y))
  }
  const start = (await shape.boundingBox())!
  const [x, y] = [start.x + start.width / 2, start.y + start.height / 2]
  await alice.page.mouse.move(x, y)
  await alice.page.mouse.down()
  await alice.page.mouse.move(x + 120, y + 90, { steps: 6 })
  expect((await shape.boundingBox())!.x).toBeGreaterThan(start.x + 100)
  expect(await distance()).toBeLessThan(8)
  await alice.page.screenshot({ path: testInfo.outputPath('dragging.png') })
  await alice.page.mouse.up()
  expect(await distance()).toBeLessThan(8)
  await expect.poll(async () => (await bob.page.locator('[data-person=alice] .their-selection').count())).toBe(1)
})

test("someone else's outline turns with the shape", async ({ enter }, testInfo) => {
  const { alice, bob } = await together(enter)
  await shapes(bob.page).first().click()
  const outline = alice.page.locator('[data-person=bob] .their-selection')
  await expect(outline).toHaveCount(1)
  const handle = (await bob.page.locator('[data-rotate]').boundingBox())!
  await bob.page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await bob.page.mouse.down()
  await bob.page.mouse.move(handle.x - 60, handle.y - 20, { steps: 6 })
  const angle = (locator: Locator) =>
    locator.evaluate((node) => {
      const { a, b } = (node as SVGGraphicsElement).getScreenCTM()!
      return (Math.atan2(b, a) * 180) / Math.PI
    })
  // It turns while the handle is still held, and stays that way after.
  await expect.poll(() => angle(outline)).toBeGreaterThan(20)
  await bob.page.mouse.up()
  await expect(status(bob.page)).toHaveText('Saved')
  const wanted = await angle(bob.page.locator('[data-testid=selection-box]'))
  await expect.poll(async () => Math.abs((await angle(outline)) - wanted)).toBeLessThan(0.5)
  await alice.page.screenshot({ path: testInfo.outputPath('turned.png') })
})

test('others see a drag while it happens', async ({ enter }, testInfo) => {
  const { alice, bob } = await together(enter)
  const [mine, theirs] = [shapes(alice.page).first(), shapes(bob.page).first()]
  const start = (await mine.boundingBox())!
  const before = (await theirs.boundingBox())!
  const [x, y] = [start.x + start.width / 2, start.y + start.height / 2]
  await alice.page.mouse.move(x, y)
  await alice.page.mouse.down()
  await alice.page.mouse.move(x + 120, y + 90, { steps: 6 })
  // Still held.
  const moved = async () => {
    const { x, y } = (await theirs.boundingBox())!
    return Math.hypot(x - before.x, y - before.y)
  }
  await expect.poll(moved, { timeout: 2000 }).toBeGreaterThan(60)
  await bob.page.screenshot({ path: testInfo.outputPath('drag.png') })
  // Going back with Escape takes it back for everyone.
  await alice.page.keyboard.press('Escape')
  await expect.poll(moved, { timeout: 2000 }).toBeLessThan(1)
  await alice.page.mouse.up()

  await alice.page.mouse.move(x, y)
  await alice.page.mouse.down()
  await alice.page.mouse.move(x + 60, y, { steps: 6 })
  await alice.page.mouse.up()
  await expect.poll(moved, { timeout: 2000 }).toBeGreaterThan(30)
  await expect(status(alice.page)).toHaveText('Saved')
  expect(await moved()).toBeGreaterThan(30)
})

test('colours take turns around what several people have selected', async ({ enter }, testInfo) => {
  const { alice, bob } = await together(enter)
  await alice.page.getByRole('button', { name: 'Share', exact: true }).click()
  await invite(alice.page, 'Carol Carter', 'editor')
  await closeDialog(alice.page)
  const carol = await enter('Carol Carter')
  await openShared(carol.page, 'Radar plan')
  await expect(shapes(carol.page)).toHaveCount(1)

  const outline = (person: string) => alice.page.locator(`[data-person=${person}] .their-selection`)
  await shapes(bob.page).first().click()
  await expect(outline('bob')).toHaveCount(1)
  // One person alone has an unbroken line.
  await expect(outline('bob')).not.toHaveAttribute('stroke-dasharray')
  await shapes(carol.page).first().click()
  await expect(outline('carol')).toHaveAttribute('stroke-dasharray')
  await expect(outline('bob')).toHaveAttribute('stroke-dasharray')
  const lines = await Promise.all(
    ['bob', 'carol'].map((person) =>
      outline(person).evaluate((line) => ({ colour: line.getAttribute('stroke'), start: Number(line.getAttribute('stroke-dashoffset')), dashes: line.getAttribute('stroke-dasharray')!.split(' ').map(Number) }))
    )
  )
  expect(lines[0]!.colour).not.toBe(lines[1]!.colour)
  // Each fills the gaps of the other.
  expect(lines[0]!.dashes).toEqual(lines[1]!.dashes)
  expect(lines[0]!.dashes[0]).toBeCloseTo(lines[0]!.dashes[1]!)
  expect(Math.abs(lines[0]!.start - lines[1]!.start)).toBeCloseTo(lines[0]!.dashes[0]!)
  await alice.page.keyboard.press('Escape')
  await alice.page.screenshot({ path: testInfo.outputPath('shared-outline.png') })
})

test('what someone is doing survives what others do', async ({ enter }) => {
  const { alice, bob } = await together(enter)
  // Both type in the same shape.
  const type = async (page: Page, where: 'Home' | 'End', words: string) => {
    await shapes(page).first().dblclick()
    await page.keyboard.press(`Control+${where}`)
    await page.keyboard.type(words)
  }
  await type(alice.page, 'End', 'radar site')
  await alice.page.keyboard.press('Escape')
  await expect(bob.page.locator('.canvas')).toContainText('radar site')
  await type(alice.page, 'End', ' two')
  await type(bob.page, 'Home', 'North ')
  await alice.page.keyboard.press('Escape')
  await expect(bob.page.locator('.live-people')).toBeAttached()
  await bob.page.keyboard.press('Escape')
  for (const { page } of [alice, bob]) await expect(page.locator('.canvas')).toContainText(/North\s*radar\s*site\s*two/)

  // The shape goes while it's being dragged.
  const box = (await shapes(bob.page).first().boundingBox())!
  await bob.page.mouse.move(box.x + 10, box.y + 10)
  await bob.page.mouse.down()
  await bob.page.mouse.move(box.x + 60, box.y + 60, { steps: 3 })
  // It's still selected after typing.
  await alice.page.keyboard.press('Delete')
  await expect(shapes(bob.page)).toHaveCount(0)
  await bob.page.mouse.move(box.x + 90, box.y + 90, { steps: 3 })
  await bob.page.mouse.up()
  await draw(bob.page, 'Ellipse', [400, 200], [500, 300])
  await expect(shapes(alice.page)).toHaveCount(1)
})

test('losing access closes the drawing, and a new role counts at once', async ({ enter }) => {
  const { alice, bob } = await together(enter, 'viewer')
  await expect(bob.page.getByRole('toolbar', { name: 'Tools' })).toHaveCount(0)
  await alice.page.getByRole('button', { name: 'Share', exact: true }).click()
  await alice.page.getByRole('combobox', { name: 'What Bob Baker can do' }).selectOption('editor')
  await expect(bob.page.getByRole('toolbar', { name: 'Tools' })).toBeVisible()
  await draw(bob.page, 'Ellipse', [400, 200], [500, 300])
  await expect(shapes(alice.page)).toHaveCount(2)
  await alice.page.getByRole('button', { name: 'Stop sharing with Bob Baker' }).click()
  await expect(bob.page.getByRole('alert')).toContainText('no longer shared with you')
  await expect(sharedIn(bob.page)).not.toContainText('Radar plan')
})

test('people to add are apart from those who have access', async ({ enter }, testInfo) => {
  const { page } = await enter('Alice Archer')
  await page.getByRole('button', { name: 'New drawing' }).click()
  await share(page, 'Radar plan')
  await invite(page, 'Bob Baker', 'editor')
  await page.getByRole('textbox', { name: 'Find people' }).fill('Carol')
  const found = page.getByRole('list', { name: 'People found' })
  await expect(found).toContainText('Carol Carter')
  const dialog = page.getByRole('dialog')
  const middle = async (part: Locator) => {
    const { y, height } = (await part.boundingBox())!
    return y + height / 2
  }
  const order = await Promise.all(
    [
      dialog.getByRole('heading', { name: 'Add people' }),
      found,
      dialog.getByRole('separator'),
      dialog.getByRole('heading', { name: 'People with access' }),
      dialog.getByRole('list', { name: 'Shared with' })
    ].map(middle)
  )
  expect(order).toEqual([...order].sort((a, b) => a - b))
  await page.screenshot({ path: testInfo.outputPath('people.png') })
})

test('someone who may only look cannot change anything, but can save a copy', async ({ enter, folder }, testInfo) => {
  const [alice, bob] = await Promise.all([enter('Alice Archer'), enter('Bob Baker')])
  await alice.page.getByRole('button', { name: 'New drawing' }).click()
  await draw(alice.page, 'Rectangle', [200, 200], [300, 300])
  await share(alice.page, 'Look only')
  await invite(alice.page, 'Bob Baker', 'viewer')

  const { page } = bob
  await refresh(page)
  await expect(sharedIn(page)).toContainText('View only')
  await openShared(page, 'Look only')
  await expect(status(page)).toHaveText('View only')
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toHaveCount(0)
  const box = (await shapes(page).first().boundingBox())!
  const middle = [box.x + box.width / 2, box.y + box.height / 2] as const
  await page.mouse.move(...middle)
  await page.mouse.down()
  await page.mouse.move(middle[0] + 80, middle[1] + 60, { steps: 4 })
  await page.mouse.up()
  // Every way of adding or changing something from the keyboard.
  for (const key of ['r', 'Delete', 'Control+d', 'ArrowRight', 'Enter', 'Control+a', 'Delete', 'Control+z']) await page.keyboard.press(key)
  await page.mouse.dblclick(...middle)
  await page.keyboard.type('words')
  await expect(shapes(page)).toHaveCount(1)
  expect(await shapes(page).first().boundingBox()).toEqual(box)
  await expect(page.locator('.connect-handle')).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('viewer.png') })

  const copy = join(folder, 'copy.drva')
  await chooseFile(bob.app, copy)
  await page.keyboard.press('Control+Shift+s')
  await expect(page.getByText('This is still the shared drawing')).toBeVisible()
  expect(await countIn(copy)).toBe(1)
})

test('says that a drawing is view only, and lets people ask to edit it', async ({ enter }, testInfo) => {
  const [alice, bob] = await Promise.all([enter('Alice Archer'), enter('Bob Baker')])
  await alice.page.getByRole('button', { name: 'New drawing' }).click()
  await draw(alice.page, 'Rectangle', [200, 200], [300, 300])
  await share(alice.page, 'Look only')
  await invite(alice.page, 'Bob Baker', 'viewer')
  await closeDialog(alice.page)
  await goHome(alice.page)

  const { page } = bob
  await refresh(page)
  await openShared(page, 'Look only')
  const notice = page.getByRole('status', { name: 'View only' })
  const box = (await shapes(page).first().boundingBox())!
  await page.mouse.click(box.x + 20, box.y + 20)
  await expect(notice).toHaveCount(0)
  // As soon as something is dragged.
  await page.mouse.move(box.x + 20, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + 90, box.y + 60, { steps: 4 })
  await expect(notice).toContainText('This drawing is view only for you.')
  await page.screenshot({ path: testInfo.outputPath('view-only.png') })
  await page.mouse.up()
  expect(await shapes(page).first().boundingBox()).toEqual(box)
  await notice.getByRole('button', { name: 'Close' }).click()
  await expect(notice).toHaveCount(0)
  // Also from the library.
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await page.getByRole('complementary', { name: 'Library' }).locator('.tile').first().dragTo(page.locator('.canvas'), { targetPosition: { x: 600, y: 420 } })
  await notice.getByRole('button', { name: 'Ask to edit' }).click()
  await expect(notice).toContainText('The owners can see that you would like to edit')
  await expect(shapes(page)).toHaveCount(1)

  await refresh(alice.page)
  await alice.page.getByRole('button', { name: '1 person asks to edit' }).click()
  await expect(alice.page.getByRole('list', { name: 'Requests to edit' })).toContainText('Bob Baker would like to edit “Look only”')
  await alice.page.screenshot({ path: testInfo.outputPath('request.png') })
  await alice.page.getByRole('button', { name: 'Allow' }).click()
  await expect(alice.page.getByRole('list', { name: 'Requests to edit' })).toHaveCount(0)
  // At once, without opening it again.
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible()
  await expect(notice).toHaveCount(0)
  await draw(page, 'Ellipse', [400, 300], [500, 400])
  await expect(shapes(page)).toHaveCount(2)
})

test('keeps classifications that are not allowed off the server', async ({ enter }, testInfo) => {
  const { page } = await enter('Alice Archer')
  const mark = async (name: string) => {
    await page.locator('.marking-strip').first().click({ button: 'right' })
    await page.getByRole('menuitemradio', { name, exact: true }).click()
  }
  await page.getByRole('button', { name: 'New drawing' }).click()
  await mark('SECRET')
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Plan')
  await page.getByRole('button', { name: 'Upload and share' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('This drawing is marked SECRET. This server only accepts UNCLASSIFIED and CUI.')
  await page.getByRole('button', { name: 'Cancel' }).click()

  await mark('CUI')
  await share(page, 'Plan')
  await closeDialog(page)
  await mark('SECRET')
  await expect(page.getByRole('dialog', { name: "That can't be in a shared drawing" })).toContainText("so SECRET wasn't added")
  await page.screenshot({ path: testInfo.outputPath('refused.png') })
  await closeDialog(page)
  await expect(page.locator('.marking-strip').first()).toHaveText('CUI')
  await mark('UNCLASSIFIED')
  await expect(page.locator('.marking-strip').first()).toHaveText('UNCLASSIFIED')
})

test('team folders share everything in them, and deleted drawings come back', async ({ enter }) => {
  const [alice, bob] = await Promise.all([enter('Alice Archer'), enter('Bob Baker')])
  const { page } = alice
  await page.getByRole('button', { name: 'New folder' }).click()
  await page.getByRole('textbox', { name: 'Folder name' }).fill('Antennas')
  await page.keyboard.press('Enter')
  await fileRow(page, 'Antennas').click()
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await invite(page, 'Bob Baker', 'editor')
  await closeDialog(page)

  await page.getByRole('button', { name: 'New drawing' }).click()
  await share(page, 'Mast')
  await closeDialog(page)
  await goHome(page)
  await refresh(bob.page)
  await expect(bob.page.getByRole('region', { name: 'Folder Antennas' })).toContainText('Nothing in this folder yet')
  await page.locator('.file-row', { hasText: 'Mast' }).dragTo(fileRow(page, 'Antennas'))
  await expect(page.getByRole('region', { name: 'Folder Antennas' })).toContainText('Mast')
  await refresh(bob.page)
  await expect(bob.page.getByRole('region', { name: 'Folder Antennas' })).toContainText('Mast')

  await fileRow(page, 'Mast').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await expect(page.getByRole('region', { name: 'Folder Antennas' })).not.toContainText('Mast')
  await refresh(bob.page)
  await expect(bob.page.getByRole('region', { name: 'Folder Antennas' })).not.toContainText('Mast')
  await openTab(page, 'Deleted')
  await fileRow(page, 'Mast').click()
  await page.getByRole('button', { name: 'Restore' }).click()
  await openTab(page, 'Home')
  await expect(page.getByRole('region', { name: 'Folder Antennas' })).toContainText('Mast')
})

test('keeps changes while the server is away', async ({ enter, server, folder }) => {
  const { app, page } = await enter('Alice Archer')
  await page.getByRole('button', { name: 'New drawing' }).click()
  await share(page, 'Offline')
  await closeDialog(page)
  await server.stop()
  await draw(page, 'Rectangle', [200, 200], [300, 300])
  await expect(page.getByRole('alert')).toContainText("The server can't be reached")
  // Work goes on, and is sent once the server is back. A local server forgets who was signed in.
  await draw(page, 'Ellipse', [400, 200], [500, 300])
  await server.start()
  // It tries again every five seconds, and each try takes a moment.
  await expect(page.getByRole('alert')).toContainText('Sign in again', { timeout: 15_000 })
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await page.getByRole('button', { name: 'Sign in as Alice Archer' }).click()
  await closeDialog(page)
  await expect(status(page)).toHaveText('Saved')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await goHome(page)
  await openShared(page, 'Offline')
  await expect(shapes(page)).toHaveCount(2)

  // It can also go to a file instead.
  await server.stop()
  await draw(page, 'Rectangle', [200, 400], [300, 500])
  const copy = join(folder, 'rescued.drva')
  await chooseFile(app, copy)
  await page.getByRole('button', { name: 'Save somewhere else' }).click()
  await expect(status(page)).toHaveText('Saved')
  expect(await countIn(copy)).toBe(3)
  await goHome(page)
  await expect(page.getByText("The server can't be reached. Everything on this computer still works.")).toBeVisible()
  await openTab(page, 'Local files')
  await expect(page.getByRole('region', { name: 'Local files' })).toContainText('rescued')
  await openTab(page, 'Home')
  await server.start()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('button', { name: 'Sign in as Alice Archer' })).toBeVisible()
})

test('keeps unsent changes as a draft if the app stops', async ({ enter, server }) => {
  const { app, page } = await enter('Alice Archer')
  await page.getByRole('button', { name: 'New drawing' }).click()
  await share(page, 'Offline')
  await closeDialog(page)
  await server.stop()
  await draw(page, 'Rectangle', [200, 200], [300, 300])
  await expect(page.getByRole('alert')).toContainText("only on this computer")
  // Longer than it waits before keeping a copy.
  await page.waitForTimeout(1500)
  await kill(app)
  await server.start()
  const again = await enter('Alice Archer')
  await again.page.getByRole('button', { name: /^Untitled/ }).dblclick()
  await expect(shapes(again.page)).toHaveCount(1)
})

test('goes back to an earlier version of a shared drawing for everyone', async ({ enter }, testInfo) => {
  const { alice, bob } = await together(enter, 'viewer')
  const open = async (page: Page) => {
    await page.getByRole('button', { name: 'Tools', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Version history', exact: true }).click()
    return page.getByRole('dialog', { name: 'Version history' })
  }
  let versions = await open(alice.page)
  await versions.getByLabel('Version name').fill('Sent for review')
  await alice.page.keyboard.press('Enter')
  await expect(versions.getByText('Sent for review')).toBeVisible()
  await versions.getByRole('button', { name: 'Close' }).click()
  await draw(alice.page, 'Ellipse', [400, 200], [500, 300])
  await expect(shapes(bob.page)).toHaveCount(2)

  // A viewer sees them, and can use one for a drawing of their own.
  const theirs = await open(bob.page)
  await expect(theirs.getByRole('button', { name: /^Restore/ })).toHaveCount(0)
  await expect(theirs.locator('.version-picture svg')).toHaveCount(1)
  await theirs.getByRole('button', { name: 'Close' }).click()

  versions = await open(alice.page)
  await versions.getByRole('button', { name: 'Restore Sent for review' }).click()
  await expect(shapes(bob.page)).toHaveCount(1)
  await expect(shapes(alice.page)).toHaveCount(1)
  versions = await open(alice.page)
  await expect(versions.getByText('Before going back to Sent for review')).toBeVisible()
  await versions.getByRole('button', { name: 'Name Before going back' }).click()
  await versions.getByLabel('New name').fill('With a circle')
  await alice.page.keyboard.press('Enter')
  await expect(versions.getByText('With a circle')).toBeVisible()
  await versions.getByRole('button', { name: /^Look at With a circle/ }).click()
  await alice.page.screenshot({ path: testInfo.outputPath('shared-versions.png') })
  await versions.getByRole('button', { name: 'Delete Sent for review' }).click()
  await expect(versions.getByText('Sent for review', { exact: true })).toHaveCount(0)
  await versions.getByRole('button', { name: 'Close' }).click()

  await (await open(bob.page)).getByRole('button', { name: 'Open With a circle as a new drawing' }).click()
  await expect(shapes(bob.page)).toHaveCount(2)
  await expect(bob.page.getByRole('list', { name: 'Also here' })).toHaveCount(0)
  await expect(shapes(alice.page)).toHaveCount(1)
})
