import { zipSync } from 'fflate'
import { layer, shapes } from './canvas'
import { expect, test } from './fixtures'
import { canvaDesign } from './samples/canva'

const file = (name: string, buffer: Buffer) => ({ name, mimeType: 'application/octet-stream', buffer })

test.describe('from the home screen', () => {
  test.use({ startAtHome: true })
  test('brings in a Canva design as editable pages', async ({ page }, testInfo) => {
    await page.getByRole('button', { name: 'Import' }).click()
    await page.screenshot({ path: testInfo.outputPath('home.png') })
    await page.getByLabel('Files to import').setInputFiles(file('Radio brief.pptx', canvaDesign()))
    await expect(page.getByText('Added 2 sections.')).toBeVisible()
    await page.getByRole('button', { name: 'Layers', exact: true }).click()
    await expect(layer(page, 'Radio brief 1')).toBeVisible()
    await expect(layer(page, 'Radio brief 2')).toBeVisible()
    await expect(page.locator('.canvas tspan')).toHaveText('Signal plan')
    await expect(page.locator('.canvas tspan').locator('..')).toHaveAttribute('fill', '#D62828')
    await expect(page.locator('.canvas path[fill="#2A9D8F"]')).toHaveCount(1)
    await expect(page.locator('.canvas rect[fill="#F4A261"]')).toHaveCount(1)
    await expect(page.locator('.canvas image')).toHaveCount(2)
    await page.keyboard.press('Escape')
    await page.screenshot({ path: testInfo.outputPath('imported.png') })
    await page.keyboard.press('Control+z')
    await expect(shapes(page)).toHaveCount(0)
  })
})

test('reads several designs from a ZIP, and explains files it cannot read', async ({ page }) => {
  const zip = Buffer.from(zipSync({ 'a.pptx': canvaDesign(), 'folder/b.pptx': canvaDesign(), 'notes.txt': Buffer.from('x') }))
  const picker = page.getByLabel('Files to import')
  await picker.setInputFiles(file('designs.zip', zip))
  await expect(page.getByText('Added 4 sections.')).toBeVisible()

  await picker.setInputFiles(file('broken.pptx', Buffer.from('not a presentation')))
  await expect(page.getByRole('alert')).toContainText("Couldn't read broken.pptx")
})
