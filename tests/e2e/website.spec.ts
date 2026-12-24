import { readFile } from 'node:fs/promises'
import { draw, shapes } from './canvas'
import { expect } from './fixtures'
import { closeDialog, countIn, goHome, invite, openShared, refresh, share, sharedIn, status, test } from './server'

test('someone on the website works with someone in the app', async ({ enter, visit }, testInfo) => {
  const [alice, bob] = await Promise.all([enter('Alice Archer'), visit('Bob Baker')])
  await expect(bob.getByRole('tab')).toHaveText(['Home', 'Shared with me', 'Deleted'])
  await expect(bob.getByRole('button', { name: 'Record' })).toHaveCount(0)
  await alice.page.getByRole('button', { name: 'New drawing' }).click()
  await draw(alice.page, 'Rectangle', [200, 200], [300, 300])
  await share(alice.page, 'Radar plan')
  await invite(alice.page, 'Bob Baker', 'editor')
  await closeDialog(alice.page)

  await refresh(bob)
  await bob.screenshot({ path: testInfo.outputPath('website-home.png') })
  await openShared(bob, 'Radar plan')
  await expect(shapes(bob)).toHaveCount(1)
  await draw(bob, 'Ellipse', [400, 200], [500, 300])
  await expect(shapes(alice.page)).toHaveCount(2)
  await expect(alice.page.locator('[data-person=bob] .their-cursor')).toContainText('Bob')
  await draw(alice.page, 'Rectangle', [200, 400], [300, 500])
  await expect(shapes(bob)).toHaveCount(3)
  await bob.keyboard.press('Control+z')
  await expect(shapes(alice.page)).toHaveCount(2)
  await bob.screenshot({ path: testInfo.outputPath('website.png') })

  // The address leads back to the drawing, and to the home screen.
  await expect(status(bob)).toHaveText('Saved')
  await bob.reload()
  await expect(shapes(bob)).toHaveCount(2)
  await bob.goBack()
  await expect(sharedIn(bob)).toContainText('Radar plan')
  await bob.goForward()
  await expect(shapes(bob)).toHaveCount(2)
})

test('the website keeps new drawings on the server, and downloads copies', async ({ visit }) => {
  const page = await visit('Alice Archer')
  await page.getByRole('button', { name: 'New drawing' }).click()
  await draw(page, 'Rectangle', [200, 200], [300, 300])
  await expect(status(page)).toHaveText('Saved')
  const copying = page.waitForEvent('download')
  await page.keyboard.press('Control+Shift+s')
  const copy = await copying
  expect(copy.suggestedFilename()).toBe('Untitled.drva')
  expect(await countIn(await copy.path())).toBe(1)

  await page.keyboard.press('Control+e')
  const exporting = page.waitForEvent('download')
  await page.getByRole('dialog', { name: 'Export or print' }).getByRole('button', { name: /^Export/ }).click()
  const picture = await exporting
  expect(picture.suggestedFilename()).toMatch(/\.png$/)
  expect((await readFile(await picture.path())).subarray(1, 4).toString()).toBe('PNG')

  // The copy comes back as a drawing of its own.
  await goHome(page)
  await expect(page.getByRole('region', { name: 'Drafts' })).toHaveCount(0)
  const choosing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Open a file' }).click()
  await (await choosing).setFiles(await copy.path())
  await expect(shapes(page)).toHaveCount(1)
  await goHome(page)
  await expect(sharedIn(page).getByRole('listitem')).toHaveCount(2)
})

test('the website keeps what it could not send, and warns before closing', async ({ visit, server }) => {
  const page = await visit('Alice Archer')
  await page.getByRole('button', { name: 'New drawing' }).click()
  await expect(status(page)).toHaveText('Saved')
  await server.stop()
  await draw(page, 'Rectangle', [200, 200], [300, 300])
  await expect(page.getByRole('alert')).toContainText('only on this computer')
  await page.waitForTimeout(1500)
  await server.start()
  // It tries again every five seconds, and each try takes a moment.
  await expect(page.getByRole('alert')).toContainText('Sign in again', { timeout: 15_000 })
  let asked = false
  page.on('dialog', (dialog) => {
    asked = dialog.type() === 'beforeunload'
    void dialog.accept()
  })
  await page.reload()
  expect(asked).toBe(true)
  await page.getByRole('button', { name: 'Sign in as Alice Archer' }).click()
  await goHome(page)
  await page.getByRole('region', { name: 'Drafts' }).getByRole('button', { name: /^Untitled/ }).dblclick()
  await expect(shapes(page)).toHaveCount(1)
  await share(page, 'Saved after all')
  await closeDialog(page)
  await goHome(page)
  await expect(page.getByRole('region', { name: 'Drafts' })).toHaveCount(0)
  await expect(sharedIn(page)).toContainText('Saved after all')
})

test('prints from the website', async ({ visit }) => {
  const page = await visit('Alice Archer')
  await page.getByRole('button', { name: 'New drawing' }).click()
  await draw(page, 'Rectangle', [200, 200], [300, 300])
  // Real print windows would stop the test. This looks at what would have been printed.
  await page.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')!
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
      get(this: HTMLIFrameElement) {
        const inside = original.get!.call(this) as Window
        inside.print = () => (document.body.dataset.printed = String(inside.document.querySelectorAll('svg, img').length))
        return inside
      }
    })
  })
  await page.keyboard.press('Control+e')
  await page.getByRole('dialog', { name: 'Export or print' }).getByRole('button', { name: 'Print' }).click()
  await expect(page.locator('body[data-printed]')).toHaveAttribute('data-printed', /[1-9]/)
})

test('strict rules go with the website, and only this computer gets in', async ({ request, server }) => {
  const at = `http://127.0.0.1:${server.port}`
  const page = await request.get(at)
  expect(page.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(await page.text()).not.toMatch(/<script>|style=/)
  expect((await request.get(`${at}/../package.json`)).status()).toBe(404)
  expect((await request.get(`${at}/assets/..%2f..%2fpackage.json`)).status()).toBe(404)
  expect((await request.get(at, { headers: { host: 'elsewhere.example' } })).status()).toBe(403)
})

test('removes the background of an image on the website', async ({ visit }) => {
  test.slow()
  const page = await visit('Alice Archer')
  await page.getByRole('button', { name: 'New drawing' }).click()
  // A parcel on grass under a blue sky.
  const parcel =
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="260" fill="#8EC5E8"/><rect y="260" width="600" height="140" fill="#6A9A4F"/><path d="M200 130h200v190H200z" fill="#B5651D"/><path d="M200 130l40-40h200l-40 40zM400 130l40-40v190l-40 40z" fill="#7A3F10"/><path d="M285 130h30v190h-30z" fill="#E8C48A"/></svg>'
  await page.getByLabel('Image files').setInputFiles({ name: 'Parcel.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(parcel) })
  const image = page.locator('.canvas image')
  const before = (await image.getAttribute('href'))!
  const outside: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'GET' && !request.url().includes('/pictures/')) outside.push(request.url())
  })
  await page.getByRole('button', { name: 'BG remove' }).click()
  await expect(image).not.toHaveAttribute('href', before, { timeout: 45_000 })
  const [sky, front] = await image.evaluate(async (element) => {
    const picture = new Image()
    picture.src = element.getAttribute('href')!
    await picture.decode()
    const context = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!
    context.drawImage(picture, 0, 0)
    return [[0.05, 0.1], [0.5, 0.6]].map(([x, y]) => context.getImageData(Math.round(x! * picture.width), Math.round(y! * picture.height), 1, 1).data[3]! / 255)
  })
  expect(sky).toBeLessThan(0.05)
  expect(front).toBeGreaterThan(0.9)
  expect(outside).toEqual([])
})

test('copies between two tabs with different drawings, with pictures', async ({ visit }, testInfo) => {
  const first = await visit('Alice Archer')
  const second = await first.context().newPage()
  await second.goto(first.url())
  await second.getByRole('button', { name: 'Sign in as Alice Archer' }).click()
  for (const page of [first, second]) await page.getByRole('button', { name: 'New drawing' }).click()
  await draw(first, 'Rectangle', [200, 200], [300, 300])
  await first.getByLabel('Image files').setInputFiles({ name: 'Mast.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#8EC5E8"/></svg>') })
  await expect(shapes(first)).toHaveCount(2)
  await first.locator('.canvas').press('Control+a')
  // Never the real clipboard of whoever runs the tests.
  const copied = await first.evaluate(() => {
    const data = new DataTransfer()
    document.body.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: data }))
    return data.types.map((type) => [type, data.getData(type)] as const)
  })
  await second.evaluate((copied) => {
    const data = new DataTransfer()
    for (const [type, value] of copied) data.setData(type, value)
    document.body.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
  }, copied)
  await expect(shapes(second)).toHaveCount(2)
  await expect(second.locator('.canvas image')).toHaveCount(1)
  await expect(status(second)).toHaveText('Saved')

  // Paste in the menu, for which a browser only gives plain text.
  const pasteFromMenu = async (text: string) => {
    await second.evaluate((text) => {
      const item = { types: text ? ['text/plain'] : [], getType: async () => new Blob([text]) }
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { read: async () => (text ? [item] : []) } })
    }, text)
    await second.evaluate(() => window.duranva.paste())
  }
  await pasteFromMenu('')
  await expect(shapes(second)).toHaveCount(4)
  await second.screenshot({ path: testInfo.outputPath('pasted.png') })
  // Something else was copied since.
  await pasteFromMenu('From elsewhere')
  await expect(shapes(second)).toHaveCount(5)
  await expect(second.locator('.canvas')).toContainText('From elsewhere')
  await expect(second.getByRole('dialog')).toHaveCount(0)
})
