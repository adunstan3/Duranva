import { join } from 'node:path'
import { draw, shapes } from './canvas'
import { chooseFile, expect, firstPage, kill, test } from './fixtures'

test('saves items to reuse in any drawing, and shares them as a pack', async ({ app, page, folder, launch }, testInfo) => {
  await draw(page, 'Rectangle', [200, 200], [300, 260])
  await draw(page, 'Ellipse', [320, 200], [400, 260])
  await page.keyboard.press('Control+a')
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await page.getByRole('button', { name: 'Save selection', exact: true }).click()
  await page.getByLabel('Name').fill('Relay mast')
  await page.keyboard.press('Enter')
  const tile = page.getByRole('button', { name: 'Relay mast', exact: true })
  await expect(tile).toBeVisible()

  await tile.dragTo(page.locator('.canvas'), { targetPosition: { x: 700, y: 400 } })
  await expect(shapes(page)).toHaveCount(4)
  await page.screenshot({ path: testInfo.outputPath('library.png') })

  const pack = join(folder, 'team.drvapack')
  await chooseFile(app, pack)
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await expect(page.getByText('Library saved to')).toBeVisible()
  await kill(app)

  // Still there next time, and the pack brings it back after it's removed.
  const next = await firstPage(await launch())
  await next.getByRole('button', { name: 'New drawing' }).click()
  await next.getByRole('button', { name: 'Library', exact: true }).click()
  await next.getByRole('button', { name: 'Remove Relay mast from the library' }).click()
  await expect(next.getByRole('button', { name: 'Relay mast', exact: true })).toHaveCount(0)
  await next.getByLabel('Library pack').setInputFiles(pack)
  await expect(next.getByText('Added 1 item')).toBeVisible()
  await next.getByRole('button', { name: 'Relay mast', exact: true }).click()
  await expect(shapes(next)).toHaveCount(2)

  await next.getByLabel('Library pack').setInputFiles({ name: 'x.drvapack', mimeType: '', buffer: Buffer.from('no') })
  await expect(next.getByRole('alert')).toContainText("isn't a Duranva library pack")
})
