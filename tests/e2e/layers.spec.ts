import type { Page } from '@playwright/test'
import { at, draw, drag, expectBox, layer, selection, shapes } from './canvas'
import { expect, test } from './fixtures'

const layerNames = (page: Page) => page.locator('.layer-name').allTextContents()

async function drawThree(page: Page): Promise<void> {
  await draw(page, 'Rectangle', [100, 100], [200, 200])
  await draw(page, 'Ellipse', [250, 100], [350, 200])
  await draw(page, 'Triangle', [500, 100], [600, 200])
}

test('groups, names, moves and ungroups', async ({ page }, testInfo) => {
  await drawThree(page)
  await drag(page, [80, 80], [360, 220])
  await page.keyboard.press('Control+g')
  await expect.poll(() => layerNames(page)).toEqual(['Triangle 1', 'Group 1', 'Ellipse 1', 'Rectangle 1'])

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
  await expect.poll(() => layerNames(page)).toEqual(['Triangle 1', 'Ellipse 1', 'Rectangle 1'])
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

test('reorders by dragging layers and with the right-click menu', async ({ page }) => {
  await drawThree(page)
  const names = page.locator('.layer-name')
  await names.nth(2).dragTo(names.nth(0), { targetPosition: { x: 20, y: 2 } })
  await expect.poll(() => layerNames(page)).toEqual(['Rectangle 1', 'Triangle 1', 'Ellipse 1'])

  await page.mouse.click(...(await at(page, 150, 150)), { button: 'right' })
  await page.getByRole('menuitem', { name: 'Send to back' }).click()
  await expect.poll(() => layerNames(page)).toEqual(['Triangle 1', 'Ellipse 1', 'Rectangle 1'])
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
