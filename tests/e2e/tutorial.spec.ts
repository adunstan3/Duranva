import type { Page } from '@playwright/test'
import { at, drag, shapes } from './canvas'
import { expect, firstPage, kill, test } from './fixtures'

const card = (page: Page) => page.getByRole('dialog', { name: 'Tutorial' })
const press = (page: Page, name: string) => card(page).getByRole('button', { name, exact: true }).click()

test('walks through the basics the first time, and is in the Help menu after that', async ({ launch }, testInfo) => {
  const app = await launch()
  const page = await app.firstWindow()
  const title = card(page).getByRole('heading')
  const done = card(page).getByRole('status')
  /** The ring is around the thing that the step is about. */
  const isRinged = async (selector: string) => {
    await expect(async () => {
      const [ring, target] = [(await page.locator('.tutorial-ring').boundingBox())!, (await page.locator(selector).first().boundingBox())!]
      expect(Math.abs(ring.x + ring.width / 2 - target.x - target.width / 2)).toBeLessThan(1)
      expect(Math.abs(ring.y + ring.height / 2 - target.y - target.height / 2)).toBeLessThan(1)
    }).toPass({ timeout: 2000 })
  }
  await expect(title).toHaveText('Welcome to Duranva')
  await page.screenshot({ path: testInfo.outputPath('welcome.png') })
  await press(page, 'Start')

  await expect(title).toHaveText('Draw a shape')
  await isRinged('.toolbar [aria-label="Rectangle"]')
  await page.screenshot({ path: testInfo.outputPath('draw.png') })
  await expect(done).toHaveCount(0)
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click()
  await drag(page, [500, 250], [700, 370])
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Next')

  await expect(title).toHaveText('Change how it looks')
  await isRinged('.properties')
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await page.getByRole('button', { name: 'Orange', exact: true }).click()
  await expect(done).toHaveText('✓ Done')
  await page.screenshot({ path: testInfo.outputPath('look.png') })
  await press(page, 'Next')

  await expect(title).toHaveText('Write in it')
  await page.mouse.dblclick(...(await at(page, 600, 310)))
  await page.keyboard.type('Radar')
  await page.mouse.click(...(await at(page, 200, 500)))
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Next')

  await expect(title).toHaveText('Connect it')
  await expect(page.locator('.tutorial-ring')).toBeHidden()
  await page.mouse.click(...(await at(page, 520, 270)))
  await isRinged('.connect-handle')
  await page.screenshot({ path: testInfo.outputPath('connect.png') })
  // It stays on the button while the shape is dragged, in every frame that's drawn.
  await page.evaluate(() => {
    const middle = (selector: string) => {
      const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect()
      return { x: x + width / 2, y: y + height / 2 }
    }
    const seen = { frames: 0, moved: 0, furthest: 0 }
    Object.assign(window, { seen })
    const start = middle('.connect-handle')
    const look = () => {
      const [ring, button] = [middle('.tutorial-ring'), middle('.connect-handle')]
      seen.frames++
      seen.moved = Math.max(seen.moved, Math.hypot(button.x - start.x, button.y - start.y))
      seen.furthest = Math.max(seen.furthest, Math.hypot(ring.x - button.x, ring.y - button.y))
    }
    // After everything else in the frame, just before it's drawn.
    const watcher = new ResizeObserver(() => {
      look()
      probe.style.width = `${(seen.frames % 2) + 1}px`
    })
    const probe = document.createElement('i')
    probe.style.cssText = 'position:fixed;width:1px;height:1px'
    document.body.append(probe)
    const next = () => {
      if (!probe.isConnected) return
      watcher.unobserve(probe)
      watcher.observe(probe)
      requestAnimationFrame(next)
    }
    next()
    Object.assign(window, { stopLooking: () => probe.remove() })
  })
  await page.mouse.move(...(await at(page, 520, 270)))
  await page.mouse.down()
  await page.mouse.move(...(await at(page, 620, 330)), { steps: 25 })
  await page.mouse.move(...(await at(page, 520, 270)), { steps: 25 })
  await page.mouse.up()
  const seen = await page.evaluate(() => {
    const { seen, stopLooking } = window as unknown as { seen: { frames: number; moved: number; furthest: number }; stopLooking: () => void }
    stopLooking()
    return seen
  })
  expect(seen.frames).toBeGreaterThan(5)
  expect(seen.moved).toBeGreaterThan(80)
  expect(seen.furthest).toBeLessThan(1)
  await page.mouse.click(...(await at(page, 722, 310)))
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Next')

  await expect(title).toHaveText('Use ready-made symbols')
  await isRinged('.panel-button >> nth=1')
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await page.getByRole('complementary', { name: 'Library' }).locator('.tile').first().click()
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Next')

  await expect(title).toHaveText('Look around')
  await isRinged('role=button[name="View"]')
  const fit = async () => {
    await page.getByRole('button', { name: 'View', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Fit everything' }).click()
  }
  await expect(done).toHaveCount(0)
  await fit()
  await expect(done).toHaveText('✓ Done')
  // Also when everything fits already, or by scrolling instead.
  await press(page, 'Back')
  await press(page, 'Next')
  await expect(done).toHaveCount(0)
  await fit()
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Back')
  await press(page, 'Next')
  await page.mouse.move(...(await at(page, 600, 200)))
  await page.mouse.wheel(0, 60)
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Next')
  await expect(title).toHaveText('Set the classification')
  await isRinged('.workspace .marking-strip')
  await expect(done).toHaveCount(0)
  await page.locator('.marking-strip').first().click({ button: 'right' })
  await page.getByRole('menuitemradio', { name: 'CUI' }).click()
  await expect(done).toHaveText('✓ Done')
  await press(page, 'Next')
  await expect(title).toHaveText('Save and export')
  await isRinged('role=button[name="File"]')
  await press(page, 'Back')
  await expect(title).toHaveText('Set the classification')
  await press(page, 'Next')
  await press(page, 'Next')
  await isRinged('role=button[name="Help"]')
  await page.screenshot({ path: testInfo.outputPath('end.png') })
  await press(page, 'Finish')
  await expect(card(page)).toHaveCount(0)
  await expect(page.locator('.tutorial-ring')).toHaveCount(0)

  // It's remembered, also after closing the app.
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  await page.evaluate(() => new Promise((ready) => setTimeout(ready, 500)))
  await app.close()
  const next = await (await launch()).firstWindow()
  await expect(next.getByRole('main', { name: 'Home' })).toBeVisible()
  await expect(card(next)).toHaveCount(0)
  await next.getByRole('button', { name: 'Help' }).click()
  await next.getByRole('button', { name: 'Tutorial' }).click()
  await expect(card(next).getByRole('heading')).toHaveText('Welcome to Duranva')
})

test('can be skipped, and keeps the open drawing when started again', async ({ app }) => {
  const page = await app.firstWindow()
  await press(page, 'Skip')
  await expect(card(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'New drawing' }).click()
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click()
  await drag(page, [500, 250], [700, 370])

  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'Tutorial' }).click()
  await expect(card(page)).toContainText('The drawing you have open is kept.')
  await press(page, 'Start')
  await expect(card(page).getByRole('heading')).toHaveText('Draw a shape')
  await expect(shapes(page)).toHaveCount(0)
  // Going home hides it. The earlier drawing is still there.
  await page.getByRole('button', { name: 'Your files' }).click()
  await expect(card(page)).toHaveCount(0)
  await page.getByRole('region', { name: 'Drafts' }).getByRole('button', { name: /^Untitled/ }).last().dblclick()
  await expect(shapes(page)).toHaveCount(1)
  await expect(card(page).getByRole('heading')).toHaveText('Draw a shape')
})

test('comes back if the app is closed before it was finished or skipped', async ({ launch }) => {
  const app = await launch()
  const page = await app.firstWindow()
  await expect(card(page)).toBeVisible()
  await kill(app)
  const next = await launch()
  await expect(card(await next.firstWindow())).toBeVisible()
  // The other tests start without it.
  await expect(card(await firstPage(next))).toHaveCount(0)
})
