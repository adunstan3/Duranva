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
  const item = page.getByRole('menuitem', { name: 'Classification', exact: true })
  const background = () => item.evaluate((button) => getComputedStyle(button).backgroundColor)
  const before = await background()
  await item.hover()
  await expect.poll(background).not.toBe(before)
})

test('the name is in the middle, and the tools are down the left, two to a row', async ({ page }, testInfo) => {
  const middle = () =>
    page.locator('.document-name').evaluate((name) => {
      const { left, right } = name.getBoundingClientRect()
      return Math.abs((left + right) / 2 - innerWidth / 2)
    })
  await expect.poll(middle).toBeLessThan(1)
  await expect(page.locator('.bar-start .actions button')).toHaveText(['File', 'View', 'Tools', 'Help'])
  const place = async (selector: string) => (await page.locator(selector).first().boundingBox())!
  const [logo, menus, rail, strip] = [await place('.top-bar h1'), await place('.top-bar'), await place('.rail'), await place('.marking-strip')]
  expect(logo.y + logo.height).toBeLessThanOrEqual(menus.height)
  expect(rail).toMatchObject({ x: 0, y: menus.height })
  // The classification is right below the top bar.
  expect(strip.y).toBe(menus.height)

  const button = async (name: string) => (await page.getByRole('button', { name, exact: true }).boundingBox())!
  const [layers, library, select, pan, rectangle] = [await button('Layers'), await button('Library'), await button('Select'), await button('Pan'), await button('Rectangle')]
  expect(library.y).toBeGreaterThanOrEqual(layers.y + layers.height)
  expect(select.y).toBeGreaterThan(library.y + library.height)
  expect(pan.y).toBe(select.y)
  expect(pan.x).toBeGreaterThan(select.x)
  expect(rectangle).toMatchObject({ x: select.x })
  expect(rectangle.y).toBeGreaterThan(select.y)
  // Lines divide the tools into groups.
  const groups = await page.locator('.toolbar').evaluate((toolbar) => {
    const names: string[][] = [[]]
    for (const child of toolbar.children) {
      if (child.matches('.divider')) names.push([])
      const name = child.matches('button') ? child : child.querySelector('button')
      if (name) names.at(-1)!.push(name.getAttribute('aria-label')!)
    }
    return names
  })
  expect(groups).toEqual([
    ['Select', 'Pan'],
    ['Rectangle', 'Ellipse', 'Polygon', 'Arrow', 'Line', 'Pen', 'Highlighter'],
    ['Text', 'Sticky note', 'Equation', 'Table'],
    ['Section', 'Image']
  ])
  // The sizes of a section open beside the tools.
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  expect((await page.getByRole('dialog', { name: 'Add a section' }).boundingBox())!.x).toBeGreaterThanOrEqual(rail.width)
  await page.screenshot({ path: testInfo.outputPath('tools.png') })
  await page.keyboard.press('Escape')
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
  await page.getByRole('button', { name: 'View', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Switch to dark mode' }).click()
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
  await expect(menu.getByRole('button').locator('span:first-child')).toHaveText(['Home', 'Save', 'Save as', 'Import', 'Export or print'])
  await menu.getByRole('button', { name: 'Import' }).click()
  await expect(menu.getByRole('button', { name: 'Choose files', exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('file.png') })
  await menu.getByRole('button', { name: /^Export or print/ }).click()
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

test('the details float over the canvas while something is selected', async ({ page }, testInfo) => {
  const tools = page.getByRole('toolbar', { name: 'Tools' })
  const details = page.getByRole('toolbar', { name: 'Properties' })
  await expect(details).toHaveCount(0)
  const before = (await page.locator('.canvas').boundingBox())!
  await draw(page, 'Rectangle', [300, 200], [500, 300])
  await expect(details).toBeVisible()
  await expect(tools).toBeVisible()
  await expect(page.getByRole('button', { name: 'Back to the tools' })).toHaveCount(0)
  // In the middle, below the classification, without moving the canvas.
  const canvas = (await page.locator('.canvas').boundingBox())!
  const pill = (await details.boundingBox())!
  expect(canvas).toEqual(before)
  expect(pill.y).toBeGreaterThan(canvas.y)
  expect(Math.abs(pill.x + pill.width / 2 - canvas.x - canvas.width / 2)).toBeLessThan(1)
  await page.screenshot({ path: testInfo.outputPath('details.png') })
  await page.mouse.click(...(await at(page, 700, 500)))
  await expect(details).toHaveCount(0)
  // Other tools can be chosen while something is selected or being typed.
  await page.mouse.dblclick(...(await at(page, 400, 250)))
  await page.keyboard.type('Relay')
  await tools.getByRole('button', { name: 'Pen' }).click()
  await expect(page.getByLabel('Edit text')).toHaveCount(0)
  await expect(page.locator('.canvas [data-element-id] tspan')).toHaveText('Relay')
  // A pen has settings of its own.
  await expect(details.getByLabel('Width')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('pen.png') })
})

test('the details line up, and text settings show once there is text', async ({ app, page }, testInfo) => {
  const details = page.getByRole('toolbar', { name: 'Properties' })
  const fill = details.getByRole('button', { name: 'Fill' })
  const size = details.getByLabel('Size', { exact: true })
  const lined = async (rows = 1) => {
    const boxes = details.locator('select, input, .swatch, .field-row button:not(select *)')
    const edges = await boxes.evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map(({ top, bottom }) => `${Math.round(top)}-${Math.round(bottom)}`))
    expect(edges.length).toBeGreaterThan(4)
    expect(new Set(edges).size).toBeLessThanOrEqual(rows)
  }
  await draw(page, 'Polygon', [300, 200], [500, 340])
  await expect(fill).toBeVisible()
  await expect(size).toHaveCount(0)
  await lined()
  // Each name is centred over its controls.
  const offsets = await details.locator('.field, .colour > button').evaluateAll((fields) =>
    fields.map((field) => {
      const middle = (element: Element) => element.getBoundingClientRect().left + element.getBoundingClientRect().width / 2
      return Math.abs(middle(field.querySelector('.caption')!) - middle(field.querySelector('.caption + *')!))
    })
  )
  expect(offsets.length).toBeGreaterThan(5)
  expect(Math.max(...offsets)).toBeLessThan(1)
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
  // Too much for one row beside the open layers.
  await lined(2)
  /** The space beside the longest row, on both sides. */
  const spare = () =>
    details.evaluate((bar) => {
      const boxes = [...bar.querySelectorAll('.field, .colour, button, .divider')].map((e) => e.getBoundingClientRect()).filter(({ width }) => width > 0)
      const { left, right } = bar.getBoundingClientRect()
      return [Math.min(...boxes.map((box) => box.left)) - left, right - Math.max(...boxes.map((box) => box.right))]
    })
  for (const side of await spare()) expect(side).toBeLessThan(20)
  await page.screenshot({ path: testInfo.outputPath('both.png') })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1000, 600))
  await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThanOrEqual(1000)
  await page.screenshot({ path: testInfo.outputPath('narrow.png') })
  for (const side of await spare()) expect(side).toBeLessThan(20)
  const [pill, canvas] = [(await details.boundingBox())!, (await page.locator('.canvas').boundingBox())!]
  expect(pill.x).toBeGreaterThanOrEqual(canvas.x)
  expect(pill.x + pill.width).toBeLessThanOrEqual(canvas.x + canvas.width)
  // The menus stay inside the canvas too, where they would otherwise be cut off.
  for (const name of ['Fill', 'Border', 'Text']) {
    await details.getByRole('button', { name, exact: true }).click()
    const menu = (await page.getByRole('dialog', { name: `${name} colour` }).boundingBox())!
    await page.screenshot({ path: testInfo.outputPath(`menu-${name}.png`) })
    expect.soft(menu.x + menu.width, name).toBeLessThanOrEqual(canvas.x + canvas.width)
    expect.soft(menu.y + menu.height, name).toBeLessThanOrEqual(canvas.y + canvas.height)
    await page.keyboard.press('Escape')
  }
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
  await page.screenshot({ path: testInfo.outputPath('rotation.png'), clip: { x: 0, y: 50, width: 1440, height: 80 } })
})

test('the lists in the details look alike, and line styles show what they look like', async ({ page }, testInfo) => {
  const details = page.getByRole('toolbar', { name: 'Properties' })
  await draw(page, 'Rectangle', [300, 250], [500, 350])
  await page.keyboard.press('Enter')
  await page.keyboard.type('Relay')
  await page.keyboard.press('Escape')
  const lists = details.locator('select')
  await expect(lists).toHaveCount(4)
  expect(await lists.evaluateAll((all) => all.map((list) => getComputedStyle(list).appearance))).toEqual(Array(4).fill('base-select'))
  await page.screenshot({ path: testInfo.outputPath('lists.png') })

  const style = details.getByLabel('Border style')
  await expect(style.locator('option svg')).toHaveCount(3)
  await style.click()
  await page.screenshot({ path: testInfo.outputPath('line-styles.png') })
  await style.getByRole('option', { name: 'Dotted' }).click()
  await expect(style).toHaveValue('dotted')

  const font = details.getByLabel('Font', { exact: true })
  const width = async () => (await font.boundingBox())!.width
  const before = await width()
  await font.click()
  await page.screenshot({ path: testInfo.outputPath('fonts.png') })
  await font.getByRole('option').last().click()
  await expect(font).not.toHaveValue('Calibri')
  expect(await width()).toBe(before)
  await details.getByLabel('Vertical position').click()
  await page.screenshot({ path: testInfo.outputPath('positions.png') })
  await page.keyboard.press('Escape')
})

test('every font, position and section size fits its list', async ({ page }, testInfo) => {
  const fits = async (name: string) => {
    const list = page.getByRole('toolbar', { name: 'Properties' }).getByLabel(name, { exact: true })
    for (const value of await list.locator('option').evaluateAll((all) => all.map((option) => (option as HTMLOptionElement).value))) {
      await list.selectOption(value)
      expect.soft(await list.evaluate((element) => element.scrollWidth - element.clientWidth), value).toBeLessThanOrEqual(0)
    }
  }
  await page.getByRole('button', { name: 'Section', exact: true }).click()
  await page.getByRole('button', { name: 'Slide (16:9)' }).click()
  await fits('Section size')
  await page.locator('.properties').screenshot({ path: testInfo.outputPath('size.png') })
  await draw(page, 'Rectangle', [350, 250], [500, 350])
  await page.keyboard.press('Enter')
  await page.keyboard.type('Relay')
  await page.keyboard.press('Escape')
  await fits('Font')
  await fits('Vertical position')
})
