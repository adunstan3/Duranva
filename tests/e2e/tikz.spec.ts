import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { draw, shapes } from './canvas'
import { chooseFile, expect, test } from './fixtures'

/** Keeps what would be copied on the page, so that the real clipboard is left alone. */
const catchCopies = (page: Page) =>
  page.evaluate(() => {
    navigator.clipboard.writeText = async (text) => void (document.body.dataset.copied = text)
  })
const copied = (page: Page) => page.evaluate(() => document.body.dataset.copied ?? '')
const viewer = (page: Page) => page.getByRole('dialog', { name: 'TikZ code' })

const sample = String.raw`\documentclass{article}
\usepackage{tikz}
\definecolor{sea}{HTML}{084A79}
\begin{document}
\begin{tikzpicture}[box/.style={draw=sea, fill=sea!15, thick, minimum width=3cm, minimum height=1.2cm}]
  \node[box] (tx) {Transmitter};
  \node[box, right=3cm of tx] (rx) {Receiver};
  \node[draw, circle, below=1.5cm of tx] (gps) {GPS};
  \draw[-latex, very thick] (tx) -- node[midway] {$f_0 = 2.4$ GHz} (rx);
  \draw[->, dashed] (gps) to[bend right=30] (rx);
  \foreach \x in {0,1,2} \fill[red!70] (\x+4, -3) circle (0.2);
  \draw[decorate, green!50!black] (0,-5) .. controls (2,-4) and (4,-6) .. (6,-5);
  \node at (3,-6) {$\frac{P_t G}{4\pi r^2}$};
\end{tikzpicture}
\end{document}`

test('exports as TikZ code to copy, view, change and save', async ({ app, page, folder }, testInfo) => {
  await catchCopies(page)
  await draw(page, 'Rectangle', [250, 200], [400, 280])
  await page.keyboard.press('Enter')
  await page.keyboard.type('Relay')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+p')
  const dialog = page.getByRole('dialog', { name: 'Export or print' })
  await expect(dialog.getByText('A complete document')).toHaveCount(0)
  await dialog.getByRole('radio', { name: /TikZ/ }).check()
  await expect(dialog.getByRole('button', { name: 'Print' })).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('options.png') })
  await dialog.getByRole('button', { name: 'View code' }).click()
  await expect(viewer(page).getByLabel('Code')).toHaveValue(/\\node\[rectangle[^\n]*\{Relay\};/)
  await expect(viewer(page).getByLabel('Code')).toHaveValue(/\\resizebox/)
  await expect(viewer(page).locator('.code-keyword').first()).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('viewer.png') })
  await viewer(page).getByRole('button', { name: 'Copy' }).click()
  await expect(viewer(page).getByRole('status')).toHaveText('Copied.')
  expect(await copied(page)).toContain('\\begin{tikzpicture}')

  // Changes go into what's saved, and can come back as shapes.
  await viewer(page).getByRole('button', { name: 'Edit' }).click()
  const field = viewer(page).getByLabel('Code')
  await field.fill((await field.inputValue()).replace('{Relay}', '{Beacon}'))
  await chooseFile(app, join(folder, 'link.tex'))
  await viewer(page).getByRole('button', { name: 'Save to file' }).click()
  await expect(viewer(page).getByRole('status')).toContainText('link.tex')
  expect(await readFile(join(folder, 'link.tex'), 'utf8')).toContain('{Beacon}')
  await viewer(page).getByRole('button', { name: 'Add as shapes' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.canvas').getByText('Beacon')).toHaveCount(1)
  await expect(page.locator('.canvas').getByText('Relay')).toHaveCount(1)
})

test('brings in TikZ from a file and from pasted code', async ({ page, folder }, testInfo) => {
  await writeFile(join(folder, 'figure.tex'), sample)
  await page.getByLabel('Files to import').first().setInputFiles(join(folder, 'figure.tex'))
  await expect(shapes(page)).toHaveCount(10)
  await expect(page.locator('.canvas').getByText('Transmitter')).toBeVisible()
  await expect(page.getByText(/Added 10 shapes from TikZ.*decorations along lines/)).toBeVisible()
  await page.keyboard.press('Shift+1')
  await page.keyboard.press('Escape')
  await page.screenshot({ path: testInfo.outputPath('imported.png') })
  await page.keyboard.press('Control+z')
  await expect(shapes(page)).toHaveCount(0)

  // Pasting straight onto the canvas works too.
  const paste = (text: string) =>
    page.evaluate((text) => {
      const data = new DataTransfer()
      data.setData('text/plain', text)
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
    }, text)
  await paste('\\draw[->] (0,0) -- (3,1);')
  await expect(shapes(page)).toHaveCount(1)
  await paste('\\draw from here')
  await expect(page.locator('.canvas').getByText('\\draw from here')).toBeVisible()

  await page.getByRole('button', { name: 'File', exact: true }).click()
  await page.getByRole('button', { name: /^Import/ }).or(page.getByRole('menuitem', { name: /^Import/ })).first().click()
  await page.getByRole('button', { name: 'Paste TikZ code' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add from TikZ code' })
  await dialog.getByLabel('Code').fill('Nothing here')
  await dialog.getByRole('button', { name: 'Add as shapes' }).click()
  await expect(dialog.getByRole('alert')).toContainText('nothing to draw')
  await dialog.getByLabel('Code').fill('\\node[draw] {Pasted};')
  await dialog.getByRole('button', { name: 'Add as shapes' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.canvas').getByText('Pasted')).toBeVisible()
})

test('writes library symbols as shapes', async ({ page }) => {
  await catchCopies(page)
  await page.keyboard.press('Control+k')
  await page.keyboard.type('yagi')
  await page.keyboard.press('Enter')
  await expect(shapes(page)).toHaveCount(1)
  await page.keyboard.press('Control+p')
  const dialog = page.getByRole('dialog', { name: 'Export or print' })
  await dialog.getByRole('radio', { name: /TikZ/ }).check()
  await dialog.getByRole('checkbox', { name: /complete document/ }).check()
  await dialog.getByRole('button', { name: 'Copy code' }).click()
  await expect(dialog).toHaveCount(0)
  expect(await copied(page)).toMatch(/^\\documentclass[\s\S]*\\begin\{scope\}\s+\\(?:path|draw|node)/)
})
