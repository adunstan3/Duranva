import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { at, drag, expectBox, layer, selection, shapes } from './canvas'
import { chooseFile, expect, firstPage, kill, test } from './fixtures'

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
  await next.getByRole('region', { name: 'Drafts' }).getByRole('button', { name: /Untitled/ }).dblclick()
  await expect.poll(() => next.locator('.canvas image').getAttribute('href')).toContain('blob:')
  await next.getByRole('button', { name: 'Layers', exact: true }).click()
  await next.locator('.layer-name', { hasText: 'Mast' }).click()
  // The whole picture is still there, so pulling the edge out brings it back.
  const cropped = (await selection(next).boundingBox())!
  const canvas = (await next.locator('.canvas').boundingBox())!
  const y = cropped.y - canvas.y + cropped.height / 2
  const start = cropped.x - canvas.x
  await drag(next, [start, y], [start - cropped.width / 3 - 5, y])
  await expect.poll(async () => {
    const { width, height } = (await selection(next).boundingBox())!
    return Math.round((width / height) * 10) / 10
  }).toBe(2)
})

test('crops, restores and stretches from the edges', async ({ page }, testInfo) => {
  await addFile(page, 'Mast.svg', svg('#084A79'))
  await expect(shapes(page)).toHaveCount(1)
  const origin = (await page.locator('.canvas').boundingBox())!
  const box = async () => (await selection(page).boundingBox())!
  const before = await box()
  const y = before.y - origin.y + before.height / 2
  const edge = async () => (await box()).x - origin.x + (await box()).width
  const handle = page.locator('[data-handle="e"]')
  expect([await handle.getAttribute('width'), await handle.getAttribute('height')]).toEqual(['6', '24'])
  await expect(page.getByRole('button', { name: 'Crop' })).toHaveCount(0)

  const start = await edge()
  await page.mouse.move(origin.x + start, origin.y + y)
  await page.mouse.down()
  await page.mouse.move(origin.x + start - 150, origin.y + y, { steps: 4 })
  await expect(page.locator('.cropped-away')).toHaveCount(1)
  await page.screenshot({ path: testInfo.outputPath('edge.png') })
  await page.mouse.up()
  await expect(page.locator('.cropped-away')).toHaveCount(0)
  expect((await box()).width).toBeCloseTo(before.width - 150, 0)
  expect((await box()).height).toBeCloseTo(before.height, 0)

  await drag(page, [start - 150, y], [start + 5, y])
  expect((await box()).width).toBeCloseTo(before.width, 0)
  await drag(page, [start, y], [start + 110, y])
  expect((await box()).width).toBeCloseTo(before.width + 100, 0)
  expect((await box()).height).toBeCloseTo(before.height, 0)
  await page.screenshot({ path: testInfo.outputPath('stretched.png') })
})

test('pastes text from another program as a text box', async ({ page }) => {
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.setData('text/plain', 'Copied from Word\r\n')
    document.querySelector('.canvas')!.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
  })
  await expect(page.locator('.canvas tspan')).toHaveText('Copied from Word')
})

test('removes the background of an image', async ({ page }, testInfo) => {
  test.slow()
  // A parcel on grass under a blue sky.
  await addFile(
    page,
    'Parcel.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="260" fill="#8EC5E8"/><rect y="260" width="600" height="140" fill="#6A9A4F"/><path d="M200 130h200v190H200z" fill="#B5651D"/><path d="M200 130l40-40h200l-40 40zM400 130l40-40v190l-40 40z" fill="#7A3F10"/><path d="M285 130h30v190h-30z" fill="#E8C48A"/></svg>`
  )
  const image = page.locator('.canvas image')
  const before = (await image.getAttribute('href'))!
  const box = (await selection(page).boundingBox())!
  await page.getByRole('button', { name: 'BG remove' }).click()
  await expect(page.getByRole('button', { name: 'Removing…' })).toBeDisabled()
  await expect(image).not.toHaveAttribute('href', before, { timeout: 25_000 })
  await expect(page.getByRole('button', { name: 'BG remove' })).toBeEnabled()
  expect(await selection(page).boundingBox()).toEqual(box)
  const opacityAt = (points: [number, number][]) =>
    image.evaluate(async (element, points) => {
      const picture = new Image()
      picture.src = element.getAttribute('href')!
      await picture.decode()
      const context = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!
      context.drawImage(picture, 0, 0)
      return points.map(([x, y]) => context.getImageData(Math.round(x * picture.width), Math.round(y * picture.height), 1, 1).data[3]! / 255)
    }, points)
  const [sky, grass, front, side] = await opacityAt([[0.05, 0.1], [0.95, 0.95], [0.5, 0.6], [0.7, 0.5]])
  expect(sky).toBeLessThan(0.05)
  expect(grass).toBeLessThan(0.05)
  expect(front).toBeGreaterThan(0.9)
  expect(side).toBeGreaterThan(0.9)
  await page.screenshot({ path: testInfo.outputPath('removed.png') })

  // Paints a bit of sky back, and takes away a bit of the parcel.
  const removed = (await image.getAttribute('href'))!
  await page.getByRole('button', { name: 'Fix cutout' }).click()
  const dialog = page.getByRole('dialog', { name: 'Fix cutout' })
  await expect(dialog.getByRole('button', { name: 'Done' })).toBeDisabled()
  await expect(dialog.locator('.cutout')).toHaveAttribute('aria-busy', 'false')
  const picture = (await dialog.locator('canvas').boundingBox())!
  const paint = async (from: [number, number], to: [number, number]) => {
    const [start, end] = [from, to].map(([x, y]) => [picture.x + x * picture.width, picture.y + y * picture.height] as const) as [[number, number], [number, number]]
    await page.mouse.move(...start)
    await page.mouse.down()
    await page.mouse.move(...end, { steps: 5 })
    await page.mouse.up()
  }
  await paint([0.03, 0.1], [0.1, 0.1])
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click()
  await paint([0.45, 0.6], [0.55, 0.6])
  await paint([0.7, 0.45], [0.7, 0.55])
  await page.screenshot({ path: testInfo.outputPath('fixing.png') })
  await dialog.getByRole('button', { name: 'Undo stroke' }).click()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(image).not.toHaveAttribute('href', removed)
  const [back, stillGone, gone, kept] = await opacityAt([[0.05, 0.1], [0.95, 0.95], [0.5, 0.6], [0.7, 0.5]])
  expect([back! > 0.95, stillGone! < 0.05, gone! < 0.05, kept! > 0.9]).toEqual([true, true, true, true])
  expect(await selection(page).boundingBox()).toEqual(box)
  await page.keyboard.press('Control+z')
  await expect(image).toHaveAttribute('href', removed)

  await page.keyboard.press('Control+z')
  await expect(image).toHaveAttribute('href', before)

  // An even colour has no subject, so it's left alone.
  await addFile(page, 'Plain.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#8EC5E8"/></svg>')
  await expect(image).toHaveCount(2)
  await page.getByRole('button', { name: 'BG remove' }).click()
  await expect(page.getByRole('alert')).toContainText('no clear subject', { timeout: 25_000 })
})

test('flips an image, also in PowerPoint', async ({ app, page, folder }, testInfo) => {
  await addFile(page, 'Mast.svg', svg('#084A79'))
  const box = (await selection(page).boundingBox())!
  const colourAt = async (x: number, y = 0.1) => {
    await page.keyboard.press('Escape')
    const { data } = await page.evaluate(
      async ([png, x, y]) => {
        const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (letter) => letter.charCodeAt(0))]))
        const context = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!
        context.drawImage(picture, 0, 0)
        return { data: [...context.getImageData(Math.round(x * picture.width), Math.round(y * picture.height), 1, 1).data.slice(0, 3)] }
      },
      [(await page.screenshot({ clip: box })).toString('base64'), x, y] as const
    )
    await page.locator('.canvas').press('Control+a')
    return `#${data.map((value) => value.toString(16).padStart(2, '0')).join('')}`.toUpperCase()
  }
  expect([await colourAt(0.1), await colourAt(0.9)]).toEqual(['#084A79', '#F2B632'])
  await page.getByRole('button', { name: 'Flip horizontally' }).click()
  expect([await colourAt(0.1), await colourAt(0.9)]).toEqual(['#F2B632', '#084A79'])
  await page.getByRole('button', { name: 'Flip vertically' }).click()
  expect([await colourAt(0.1), await colourAt(0.9)]).toEqual(['#F2B632', '#084A79'])
  expect(await selection(page).boundingBox()).toEqual(box)
  await page.screenshot({ path: testInfo.outputPath('flipped.png') })
  await chooseFile(app, join(folder, 'flipped.pptx'))
  await page.locator('.canvas').press('Control+e')
  await page.getByRole('radio', { name: /^PowerPoint/ }).check()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(strFromU8(unzipSync(await readFile(join(folder, 'flipped.pptx')))['ppt/slides/slide1.xml']!)).toContain('flipH="1" flipV="1"')
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  expect([await colourAt(0.1), await colourAt(0.9)]).toEqual(['#084A79', '#F2B632'])
})
