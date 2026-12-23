import type { Page } from '@playwright/test'
import { at, drag, expectBox, layer, selection, shapes, showTools } from './canvas'
import { expect, firstPage, kill, test } from './fixtures'

const svg = (colour: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="200" height="200" fill="${colour}"/><rect x="200" width="200" height="200" fill="#F2B632"/><circle cx="200" cy="100" r="60" fill="#fff"/></svg>`

const addFile = (page: Page, name: string, content: string) =>
  page.getByLabel('Image files').setInputFiles({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(content) })

/** Pastes or drops a PNG made in the page, so the real clipboard is never touched. */
const send = (page: Page, type: 'paste' | 'drop', x = 0, y = 0) =>
  page.evaluate(
    async ([type, x, y]) => {
      const canvas = document.createElement('canvas')
      canvas.width = 120
      canvas.height = 80
      canvas.getContext('2d')!.fillRect(10, 10, 50, 50)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
      const data = new DataTransfer()
      data.items.add(new File([blob!], 'image.png', { type: 'image/png' }))
      const target = document.querySelector('.canvas')!
      const { left, top } = target.getBoundingClientRect()
      const init = { bubbles: true, cancelable: true }
      target.dispatchEvent(
        type === 'paste'
          ? new ClipboardEvent('paste', { ...init, clipboardData: data })
          : new DragEvent('drop', { ...init, dataTransfer: data, clientX: left + x, clientY: top + y })
      )
    },
    [type, x, y] as const
  )

test('adds images from files, pasting and dropping', async ({ page }) => {
  await addFile(page, 'Site photo.svg', svg('#084A79'))
  await expect(layer(page, 'Site photo')).toBeVisible()
  await expect.poll(() => page.locator('.canvas image').first().getAttribute('href')).toContain('blob:')

  await send(page, 'paste')
  await expect(layer(page, 'Image 1')).toBeVisible()
  await send(page, 'drop', 200, 150)
  await expect(layer(page, 'Image 2')).toBeVisible()
  await expectBox(shapes(page).nth(2), { x: 140, y: 110, width: 120, height: 80 })

  await showTools(page)
  await addFile(page, 'notes.svg', 'just some text')
  await expect(page.getByRole('alert')).toContainText("Couldn't add notes.svg")
})

test('crops an image, and keeps it after a crash', async ({ app, page, launch }, testInfo) => {
  await addFile(page, 'Mast.svg', svg('#084A79'))
  await expect(shapes(page)).toHaveCount(1)
  const before = (await selection(page).boundingBox())!
  const origin = (await page.locator('.canvas').boundingBox())!
  const left = before.x - origin.x
  const middle: [number, number] = [left + 200, before.y - origin.y + 100]

  await page.mouse.dblclick(...(await at(page, ...middle)))
  await expect(page.getByTestId('crop-frame')).toBeVisible()
  await drag(page, [left, middle[1]], [left + 100, middle[1]])
  await page.screenshot({ path: testInfo.outputPath('cropping.png') })
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('crop-frame')).toHaveCount(0)
  const width = async () => Math.round((await selection(page).boundingBox())!.width)
  const full = Math.round(before.width)
  await expect.poll(width).toBe(full - 100)

  // Corners keep the proportions.
  const box = (await selection(page).boundingBox())!
  await drag(page, [box.x + box.width - origin.x, box.y + box.height - origin.y], [box.x + box.width / 2 - origin.x, box.y + box.height - origin.y - 5])
  await expect.poll(async () => {
    const { width, height } = (await selection(page).boundingBox())!
    return Math.abs(width / height - box.width / box.height) < 0.05
  }).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('cropped.png') })

  await expect(page.getByRole('status')).toHaveText('Saved')
  await kill(app)
  const next = await firstPage(await launch())
  await next.getByRole('region', { name: 'Drafts' }).getByRole('button', { name: /Untitled/ }).click()
  await expect.poll(() => next.locator('.canvas image').getAttribute('href')).toContain('blob:')
  await next.getByRole('button', { name: 'Layers', exact: true }).click()
  await next.locator('.layer-name', { hasText: 'Mast' }).click()
  await next.getByRole('button', { name: 'Uncrop' }).click()
  await expect(next.getByRole('button', { name: 'Uncrop' })).toBeDisabled()
})

test('pastes text from another program as a text box', async ({ page }) => {
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.setData('text/plain', 'Copied from Word\r\n')
    document.querySelector('.canvas')!.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
  })
  await expect(page.locator('.canvas tspan')).toHaveText('Copied from Word')
})
