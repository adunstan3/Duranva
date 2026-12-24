import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { request } from 'node:http'
import { join } from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { draw, shapes } from './canvas'
import { chooseFile, expect, test } from './fixtures'

interface Entry { command: string; args: string[]; env: Record<string, string>; url: string; headers: Record<string, string> }
interface Result { content: { type: string; text: string; data: string }[]; isError?: boolean }

const dialog = (page: Page) => page.getByRole('dialog', { name: 'AI agents' })
const open = async (page: Page) => {
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'AI agents' }).click()
}

/** Turns agents on, with a folder of this test's own. */
async function turnOn(app: ElectronApplication, page: Page, folder: string): Promise<{ files: string; address: Entry; bridge: Entry }> {
  const files = join(folder, 'agents')
  mkdirSync(files)
  await open(page)
  await dialog(page).getByLabel('Let AI agents connect').check()
  await chooseFile(app, files)
  await dialog(page).getByRole('button', { name: 'Choose another folder' }).click()
  await expect(dialog(page)).toContainText(files)
  const bridge = JSON.parse(await dialog(page).getByLabel('Setup').innerText()).mcpServers.duranva as Entry
  const secret = await page.evaluate(() => window.duranva.agents!.getState())
  const address = JSON.parse(secret.addressSetup!).mcpServers.duranva as Entry
  await dialog(page).getByRole('button', { name: 'Close' }).click()
  return { files, address, bridge }
}

const post = ({ url }: Entry, headers: Record<string, string>, body: object) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    const sent = request(url, { method: 'POST', headers }, (response) => {
      let text = ''
      response.on('data', (part) => (text += part))
      response.on('end', () => resolve({ status: response.statusCode!, body: text }))
    })
    sent.on('error', reject)
    sent.end(JSON.stringify(body))
  })

const callerOf = (entry: Entry) => async (name: string, given: object = {}): Promise<Result> => {
  const { body } = await post(entry, entry.headers, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: given } })
  return JSON.parse(body).result
}
const read = ({ content }: Result) => JSON.parse(content[0]!.text)

test('an agent draws, looks, exports sections and undoes only its own work', async ({ app, page, folder }, testInfo) => {
  const { files, address } = await turnOn(app, page, folder)
  const call = callerOf(address)
  const added = read(await call('add_elements', {
    elements: [
      { type: 'section', key: 'page', name: 'Radio link', format: 'slide' },
      { type: 'rectangle', key: 'a', text: 'Radio', x: 200, y: 200, inside: 'page' },
      { type: 'ellipse', key: 'b', text: 'Relay', x: 700, y: 200, inside: 'page', fill: '#DCEAF4' },
      { type: 'arrow', from: 'a', to: 'b', text: 'VHF' }
    ]
  }))
  await expect(shapes(page)).toHaveCount(4)
  const relay = added.added.find((e: { text?: string }) => e.text === 'Relay')
  const arrow = added.added.find((e: { type: string }) => e.type === 'arrow')
  expect(arrow.from.name).toBe('Radio')
  await page.screenshot({ path: testInfo.outputPath('drawn.png') })

  expect(read(await call('read_drawing', { containing: 'relay' })).total).toBe(1)
  const seen = await call('see_drawing', { section: 'Radio link' })
  expect(Buffer.from(seen.content[0]!.data, 'base64').subarray(1, 4).toString()).toBe('PNG')

  // The arrow follows what it's joined to.
  await call('change_elements', { elements: [{ id: relay.id, y: 400, text: 'Relay B' }] })
  const now = read(await call('read_drawing')).elements
  expect(now.find((e: { id: string }) => e.id === arrow.id).to.name).toBe('Relay B')
  expect(now.find((e: { id: string }) => e.id === arrow.id).height).toBeGreaterThan(100)
  await call('undo')
  await expect(page.locator('.canvas').getByText('Relay B')).toHaveCount(0)

  // What the user did is theirs.
  await draw(page, 'Rectangle', [20, 500], [80, 560])
  expect((await call('undo')).isError).toBe(true)

  for (const type of ['png', 'svg', 'pdf', 'pptx', 'drva']) expect((await call('export', { type, sections: ['Radio link'], name: 'Link' })).isError, type).toBeUndefined()
  expect(readdirSync(files).sort()).toEqual(['Link.drva', 'Link.pdf', 'Link.png', 'Link.pptx', 'Link.svg'])
  // A second one never replaces the first.
  await call('export', { type: 'png', name: 'Link' })
  expect(existsSync(join(files, 'Link (2).png'))).toBe(true)

  await call('save', { name: 'Whole' })
  await expect(page.getByText('Whole', { exact: true }).first()).toBeVisible()
  await call('new_drawing')
  await expect(shapes(page)).toHaveCount(0)
  expect(read(await call('list_drawings')).drawings.map((d: { name: string }) => d.name).sort()).toEqual(['Link', 'Whole'])
  // The arrow went into the file with its section.
  await call('open_drawing', { name: 'Link' })
  await expect(page.locator('.canvas').getByText('VHF')).toHaveCount(1)
  await expect(page.locator('.layer-name', { hasText: 'Not in a section' })).toHaveCount(0)

  const wrong = await call('add_elements', { elements: [{ type: 'arrow', from: 'nothing', to: 'nobody' }] })
  expect(wrong.isError).toBe(true)
  expect(wrong.content[0]!.text).toContain('nothing')
})

test('only programs with the secret get in, and only as far as the user allows', async ({ app, page, folder }) => {
  const { address } = await turnOn(app, page, folder)
  const call = callerOf(address)
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' }
  const status = async (headers: Record<string, string>) => (await post(address, headers, list)).status
  expect(await status(address.headers)).toBe(200)
  expect(await status({})).toBe(403)
  expect(await status({ Authorization: 'Bearer wrong' })).toBe(403)
  expect(await status({ ...address.headers, Origin: 'https://example.com' })).toBe(403)
  expect(await status({ ...address.headers, Host: 'example.com' })).toBe(403)

  await open(page)
  await expect(dialog(page).getByLabel('They can use drawings above UNCLASSIFIED')).not.toBeChecked()
  await dialog(page).getByLabel('They can change drawings').uncheck()
  await expect(dialog(page).getByLabel('They can change drawings')).not.toBeChecked()
  const names = JSON.parse((await post(address, address.headers, list)).body).result.tools.map((t: { name: string }) => t.name)
  expect(names).toContain('read_drawing')
  expect(names).not.toContain('add_elements')
  expect((await call('add_elements', { elements: [{ type: 'rectangle' }] })).isError).toBe(true)
  await dialog(page).getByRole('button', { name: 'Close' }).click()

  // CUI is off limits until the user says otherwise.
  expect((await call('read_drawing')).isError).toBeUndefined()
  await page.getByRole('button', { name: 'Tools', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Classification' }).click()
  await page.getByRole('radio', { name: 'CUI', exact: true }).check()
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.locator('.marking-strip').first()).toHaveText('CUI')
  for (const name of ['read_drawing', 'see_drawing']) expect((await call(name)).isError, name).toBe(true)
  expect((await call('export', { type: 'png' })).isError).toBe(true)
  await open(page)
  await dialog(page).getByLabel('They can use drawings above UNCLASSIFIED').check()
  await expect(dialog(page)).toContainText('entirely on this computer and is approved')
  expect((await call('read_drawing')).isError).toBeUndefined()

  await dialog(page).getByLabel('Let AI agents connect').uncheck()
  await expect(dialog(page).getByLabel('Setup')).toHaveCount(0)
  await expect(status(address.headers)).rejects.toThrow()
})

test('an AI program connects through the setup it was given', async ({ app, page, folder }, testInfo) => {
  const { bridge } = await turnOn(app, page, folder)
  await open(page)
  await page.screenshot({ path: testInfo.outputPath('dialog.png') })
  expect(JSON.stringify(bridge)).not.toMatch(/[0-9a-f]{64}/)
  const program = spawn(bridge.command, bridge.args, { env: { ...process.env, ...bridge.env } })
  try {
    const lines: { id: number; result: { serverInfo: { name: string }; tools: unknown[] } }[] = []
    let rest = ''
    program.stdout.on('data', (part) => {
      const parts = (rest + part).split('\n')
      rest = parts.pop()!
      lines.push(...parts.map((line) => JSON.parse(line)))
    })
    const send = (message: object) => program.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
    send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } })
    await expect.poll(() => lines.length).toBe(1)
    send({ method: 'notifications/initialized' })
    send({ id: 2, method: 'tools/list' })
    await expect.poll(() => lines.length).toBe(2)
    expect(lines[0]!.result.serverInfo.name).toBe('duranva')
    expect(lines[1]!.result.tools.length).toBeGreaterThan(10)
  } finally {
    program.kill()
  }
})
