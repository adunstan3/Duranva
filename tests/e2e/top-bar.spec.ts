import { at, draw } from './canvas'
import { expect, test } from './fixtures'

test('every button in the top bar reacts to the mouse', async ({ page }, testInfo) => {
  const colour = (name: string) =>
    page.getByRole('button', { name, exact: true }).evaluate((button) => getComputedStyle(button).backgroundColor)
  for (const name of ['Your files', 'File', 'View', 'Tools', 'Record']) {
    const before = await colour(name)
    await page.getByRole('button', { name, exact: true }).hover()
    await expect.poll(() => colour(name)).not.toBe(before)
  }
  await page.waitForTimeout(200)
  await page.screenshot({ path: testInfo.outputPath('hover.png'), clip: { x: 1040, y: 0, width: 400, height: 60 } })

  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  const item = page.getByRole('menuitem', { name: 'Dark mode' })
  const background = () => item.evaluate((button) => getComputedStyle(button).backgroundColor)
  const before = await background()
  await item.hover()
  await expect.poll(background).not.toBe(before)
})

test('the name is in the middle, and undo and redo are with the tools', async ({ page }, testInfo) => {
  const middle = () =>
    page.locator('.document-name').evaluate((name) => {
      const { left, right } = name.getBoundingClientRect()
      return Math.abs((left + right) / 2 - innerWidth / 2)
    })
  await expect.poll(middle).toBeLessThan(1)
  await expect(page.locator('.bar-start .actions button')).toHaveText(['File', 'View', 'Layers', 'Library', 'Tools', 'Help'])
  const names = () => page.locator('.properties button').evaluateAll((all) => all.slice(0, 5).map((button) => button.getAttribute('aria-label')))
  expect(await names()).toEqual(['Select', 'Pan', 'Undo', 'Redo', 'Rectangle'])
  await page.screenshot({ path: testInfo.outputPath('tools.png') })
  // The logo is inside the dark bar, and the white bar starts at the edge of the window.
  const [logo, menus, tools] = await Promise.all(
    ['.top-bar h1', '.top-bar', '.properties'].map(async (part) => (await page.locator(part).boundingBox())!)
  )
  expect(logo!.y + logo!.height).toBeLessThanOrEqual(menus!.height)
  expect(tools).toMatchObject({ x: 0, y: menus!.height })
  expect((await page.getByRole('button', { name: 'Select', exact: true }).boundingBox())!.x).toBeLessThan(20)
  await draw(page, 'Rectangle', [300, 200], [500, 300])
  // They stay at the left while something is selected.
  expect((await names()).slice(0, 3)).toEqual(['Undo', 'Redo', 'Back to the tools'])
  await page.screenshot({ path: testInfo.outputPath('selected.png') })
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.canvas [data-element-id]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(page.locator('.canvas [data-element-id]')).toHaveCount(1)
  expect(await middle()).toBeLessThan(1)
  await page.getByRole('button', { name: 'Help' }).click()
  await page.screenshot({ path: testInfo.outputPath('bar.png') })
})

test('the top bar is the title bar', async ({ app, page }, testInfo) => {
  const region = (selector: string) =>
    page.locator(selector).first().evaluate((element) => getComputedStyle(element).getPropertyValue('-webkit-app-region'))
  expect(await region('.top-bar')).toBe('drag')
  expect(await region('.record')).toBe('no-drag')

  // Windows draws the window buttons, so they have to follow the colours of the bar.
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]!
    window.setTitleBarOverlay = (options) => window.setTitle(JSON.stringify(options))
  })
  const colours = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getTitle())
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Dark mode' }).click()
  await expect.poll(colours).toBe(JSON.stringify({ color: '#03141F', symbolColor: '#FFFFFF', height: 32 }))

  // Everything still fits at the smallest size, clear of the window buttons.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1000, 600))
  await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThanOrEqual(1000)
  await page.screenshot({ path: testInfo.outputPath('small.png') })
  const box = (await page.locator('.record').boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(1000 - 138)
})

test('the File menu saves, imports and exports, and the logo leads to the files', async ({ page }, testInfo) => {
  const menu = page.getByRole('dialog', { name: 'File' })
  const file = page.getByRole('button', { name: 'File', exact: true })
  await file.click()
  await expect(menu.getByRole('button').locator('span:first-child')).toHaveText(['Home', 'Save', 'Save as…', 'Import', 'Export or print…'])
  await menu.getByRole('button', { name: 'Import' }).click()
  await expect(menu.getByRole('button', { name: 'Choose files…' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('file.png') })
  await menu.getByRole('button', { name: /^Export or print…/ }).click()
  await expect(menu).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: /Export/ })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Your files' }).click()
  await expect(page.getByRole('main', { name: 'Home' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Your files' })).toHaveCount(0)
  await expect(page.getByRole('img', { name: 'Duranva' })).toBeVisible()
  // Home in the File menu leads there too.
  await page.getByRole('button', { name: 'New drawing' }).click()
  await file.click()
  await menu.getByRole('button', { name: 'Home' }).click()
  await expect(page.getByRole('main', { name: 'Home' })).toBeVisible()
})

test('the bar shows the tools, or the details of what is selected', async ({ page }, testInfo) => {
  const tools = page.getByRole('toolbar', { name: 'Tools' })
  const details = page.getByRole('toolbar', { name: 'Properties' })
  await expect(tools).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('tools.png') })
  await draw(page, 'Rectangle', [300, 200], [500, 300])
  await expect(details).toBeVisible()
  await expect(tools).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('details.png') })
  await page.mouse.click(...(await at(page, 700, 500)))
  await expect(tools).toBeVisible()
  await expect(details).toHaveCount(0)
  await page.mouse.click(...(await at(page, 400, 250)))
  await details.getByRole('button', { name: 'Back to the tools' }).click()
  await expect(tools).toBeVisible()
  // A pen has settings of its own, beside the tools.
  await tools.getByRole('button', { name: 'Pen' }).click()
  await expect(tools).toBeVisible()
  await expect(details.getByLabel('Width')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('pen.png') })
})

test('the details line up, and text settings show once there is text', async ({ app, page }, testInfo) => {
  const details = page.getByRole('toolbar', { name: 'Properties' })
  const fill = details.getByRole('button', { name: 'Fill' })
  const size = details.getByLabel('Size', { exact: true })
  const lined = async () => {
    const boxes = details.locator('select, input, .swatch, .field-row button')
    const edges = await boxes.evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map(({ top, bottom }) => `${Math.round(top)}-${Math.round(bottom)}`))
    expect(edges.length).toBeGreaterThan(4)
    expect(new Set(edges).size).toBe(1)
  }
  await draw(page, 'Polygon', [300, 200], [500, 340])
  await expect(fill).toBeVisible()
  await expect(size).toHaveCount(0)
  await lined()
  await page.screenshot({ path: testInfo.outputPath('shape.png') })

  await page.keyboard.press('Enter')
  await page.keyboard.type('Relay')
  await expect(size).toBeVisible()
  await expect(fill).toHaveCount(0)
  await lined()
  await page.screenshot({ path: testInfo.outputPath('typing.png') })

  await page.keyboard.press('Escape')
  await expect(size).toBeVisible()
  await expect(fill).toBeVisible()
  await lined()
  await page.screenshot({ path: testInfo.outputPath('both.png') })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1000, 600))
  await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThanOrEqual(1000)
  await page.screenshot({ path: testInfo.outputPath('narrow.png') })
})

test('a rotation with a decimal fits its box', async ({ page }, testInfo) => {
  await draw(page, 'Rectangle', [300, 200], [500, 300])
  const rotation = page.getByRole('toolbar', { name: 'Properties' }).getByLabel('Rotation')
  await rotation.fill('347.2')
  await rotation.press('Enter')
  await expect(rotation).toHaveValue('347.2')
  const spare = await rotation.evaluate((input: HTMLInputElement) => {
    const { font, paddingLeft, paddingRight } = getComputedStyle(input)
    const context = document.createElement('canvas').getContext('2d')!
    context.font = font
    const arrows = 16
    return input.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) - arrows - context.measureText(input.value).width
  })
  expect(spare).toBeGreaterThanOrEqual(0)
  await rotation.hover()
  await page.screenshot({ path: testInfo.outputPath('rotation.png'), clip: { x: 0, y: 50, width: 1440, height: 60 } })
})
