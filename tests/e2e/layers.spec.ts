import type { Page } from '@playwright/test'
import { at, draw, drag, expectBox, layer, selection, shapes } from './canvas'
import { expect, test } from './fixtures'

const layerNames = (page: Page) => page.locator('.layer-name').allTextContents()

async function drawThree(page: Page): Promise<void> {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await draw(page, 'Ellipse', [250, 100], [350, 200])
  await draw(page, 'Polygon', [500, 100], [600, 200])
}

test('groups, names, moves and ungroups', async ({ page }, testInfo) => {
  await drawThree(page)
  await drag(page, [80, 80], [360, 220])
  await page.keyboard.press('Control+g')
  await expect.poll(() => layerNames(page)).toEqual(['Polygon 1', 'Group 1', 'Ellipse 1', 'Rectangle 1'])

  await layer(page, 'Group 1').dblclick()
  await page.getByLabel('Layer name').fill('Radar site')
  await page.getByLabel('Layer name').press('Enter')
  await expect(page.locator('.layer-name', { hasText: 'Radar site' })).toBeVisible()

  // Dragging one member moves the whole group.
  await page.mouse.click(...(await at(page, 700, 500)))
  await drag(page, [150, 150], [170, 250])
  await expectBox(shapes(page).nth(0), { x: 120, y: 200, width: 100, height: 100 })
  await expectBox(shapes(page).nth(1), { x: 270, y: 200, width: 100, height: 100 })
  await page.screenshot({ path: testInfo.outputPath('layers.png') })

  // Double-clicking goes inside it.
  await page.mouse.dblclick(...(await at(page, 170, 250)))
  await drag(page, [170, 250], [170, 350])
  await expectBox(shapes(page).nth(0), { x: 120, y: 300, width: 100, height: 100 })
  await expectBox(shapes(page).nth(1), { x: 270, y: 200, width: 100, height: 100 })

  await page.locator('.layer-name', { hasText: 'Radar site' }).click()
  await page.keyboard.press('Control+Shift+g')
  await expect.poll(() => layerNames(page)).toEqual(['Polygon 1', 'Ellipse 1', 'Rectangle 1'])
})

test('locks and hides', async ({ page }) => {
  await drawThree(page)
  await page.getByRole('button', { name: 'Lock Rectangle 1' }).click()
  await page.mouse.click(...(await at(page, 700, 500)))
  await drag(page, [150, 150], [300, 300])
  await expectBox(shapes(page).nth(0), { x: 100, y: 100, width: 100, height: 100 })

  await layer(page, 'Rectangle 1').click()
  await expect(selection(page)).toHaveClass(/locked/)
  await expect(page.locator('.handle')).toHaveCount(0)

  await page.getByRole('button', { name: 'Hide Ellipse 1' }).click()
  await expect(shapes(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'Show Ellipse 1' }).click()
  await expect(shapes(page)).toHaveCount(3)
})

test('locks in place with the button in the details', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [200, 150], [400, 300])
  const lock = page.getByRole('button', { name: 'Lock', exact: true })
  const unlock = page.getByRole('button', { name: 'Unlock', exact: true })
  await page.screenshot({ path: testInfo.outputPath('unlocked.png') })
  await expect(page.getByRole('toolbar', { name: 'Properties' }).getByRole('button', { name: 'Lock', exact: true })).toBeVisible()
  await expect(page.locator('.canvas').getByRole('button', { name: 'Lock', exact: true })).toHaveCount(0)
  await lock.click()
  await expect(unlock).toBeVisible()
  await expect(page.locator('.handle')).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('locked.png') })

  // It stays put, and a click selects it again so that it can be unlocked.
  await page.mouse.click(...(await at(page, 700, 500)))
  await expect(unlock).toHaveCount(0)
  await drag(page, [300, 220], [500, 400])
  await expectBox(shapes(page).nth(0), { x: 200, y: 150, width: 200, height: 150 })
  await expect(selection(page)).toHaveCount(0)
  await page.mouse.click(...(await at(page, 300, 220)))
  await expect(selection(page)).toHaveClass(/locked/)
  await unlock.click()
  await drag(page, [300, 220], [350, 250])
  await expectBox(shapes(page).nth(0), { x: 250, y: 180, width: 200, height: 150 })

  // A locked group unlocks as a whole.
  await draw(page, 'Ellipse', [600, 150], [700, 250])
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+g')
  await lock.click()
  await page.mouse.click(...(await at(page, 700, 500)))
  await page.mouse.click(...(await at(page, 650, 200)), { button: 'right' })
  await expect(page.getByRole('menuitem', { name: 'Unlock' })).toBeVisible()
  await page.keyboard.press('Escape')
  await unlock.click()
  await expect(page.locator('.handle').first()).toBeVisible()
})

test('reorders by dragging layers and with the right-click menu', async ({ page }) => {
  await drawThree(page)
  const names = page.locator('.layer-name')
  await names.nth(2).dragTo(names.nth(0), { targetPosition: { x: 20, y: 2 } })
  await expect.poll(() => layerNames(page)).toEqual(['Rectangle 1', 'Polygon 1', 'Ellipse 1'])

  await page.mouse.click(...(await at(page, 150, 150)), { button: 'right' })
  await page.getByRole('menuitem', { name: 'Send to back' }).click()
  await expect.poll(() => layerNames(page)).toEqual(['Polygon 1', 'Ellipse 1', 'Rectangle 1'])
  await expect(page.getByRole('menu')).toHaveCount(0)
})

test('duplicates, copies, cuts and pastes', async ({ page }) => {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await page.keyboard.press('Control+d')
  await expectBox(shapes(page).nth(1), { x: 120, y: 120, width: 100, height: 100 })

  // Uses events with their own clipboard, so that tests never touch the real one.
  const clipboard = (types: string[]) =>
    page.evaluate((types) => {
      const clipboardData = new DataTransfer()
      for (const type of types) document.dispatchEvent(new ClipboardEvent(type, { clipboardData, cancelable: true }))
    }, types)

  await clipboard(['copy', 'paste', 'paste'])
  await expect(shapes(page)).toHaveCount(4)
  await expectBox(shapes(page).nth(3), { x: 160, y: 160, width: 100, height: 100 })

  await clipboard(['cut'])
  await expect(shapes(page)).toHaveCount(3)
  await page.keyboard.press('Control+z')
  await clipboard(['cut', 'paste'])
  await expectBox(shapes(page).nth(3), { x: 160, y: 160, width: 100, height: 100 })
})

test('collapses everything that is not in a section', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [600, 100], [700, 200])
  await draw(page, 'Ellipse', [600, 250], [700, 350])
  const heading = page.getByRole('button', { name: /^Not in a section/ })
  // Without sections, there's nothing to tell them apart from.
  await expect(heading).toHaveCount(0)
  await draw(page, 'Section', [100, 150], [400, 400])
  await draw(page, 'Polygon', [150, 200], [250, 300])
  await expect(heading).toHaveAttribute('aria-expanded', 'true')
  await expect(heading).toContainText('2')
  await expect.poll(() => layerNames(page)).toEqual(['Ellipse 1', 'Rectangle 1', 'Section 1', 'Polygon 1'])
  await page.screenshot({ path: testInfo.outputPath('open.png') })

  await heading.click()
  await expect(heading).toHaveAttribute('aria-expanded', 'false')
  await expect.poll(() => layerNames(page)).toEqual(['Section 1', 'Polygon 1'])
  // They're only out of the list.
  await expect(shapes(page)).toHaveCount(4)
  await page.screenshot({ path: testInfo.outputPath('collapsed.png') })
  await heading.click()
  await layer(page, 'Ellipse 1').dragTo(layer(page, 'Section 1'))
  await expect(heading).toContainText('1')
  await expect.poll(() => layerNames(page)).toEqual(['Rectangle 1', 'Section 1', 'Ellipse 1', 'Polygon 1'])
})
