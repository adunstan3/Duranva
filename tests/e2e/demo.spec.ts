import { join } from 'node:path'
import { chromium, type Page } from '@playwright/test'
import { draw, shapes } from './canvas'
import { expect, firstPage, test as base } from './fixtures'
import { closeDialog, goHome, invite, openShared, refresh, share, sharedIn } from './server'

// This computer stands in for the network, because Windows would ask about a real one.
const test = base.extend({ startAtHome: true, environment: { DURANVA_DEMO_NETWORK: '127.0.0.1,tester.example' } })
const demoOf = (page: Page) => page.getByRole('region', { name: 'Demo for testers' })
const signIn = async (page: Page, name: string) => {
  await page.getByRole('button', { name: `Sign in as ${name}` }).click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
}
const shareWithBob = async (page: Page) => {
  await page.getByRole('button', { name: 'New drawing' }).click()
  await draw(page, 'Rectangle', [200, 200], [300, 300])
  await share(page, 'Radar plan')
  await invite(page, 'Bob Baker', 'editor')
  await closeDialog(page)
}

test('testers on two computers work together in a demo', async ({ launch, folder }, testInfo) => {
  const [host, guest] = await Promise.all(['host', 'guest'].map(async (name) => firstPage(await launch(`--user-data-dir=${join(folder, name)}`)))) as [Page, Page]
  await expect(sharedIn(host)).toHaveCount(0)
  await demoOf(host).getByRole('checkbox', { name: 'Let others on my network' }).check()
  await expect(demoOf(host)).toContainText("isn't encrypted")
  await host.screenshot({ path: testInfo.outputPath('before.png') })
  await demoOf(host).getByRole('button', { name: 'Start a demo' }).click()
  await expect(demoOf(host)).toContainText('Others on your network can join', { timeout: 20_000 })
  const address = /http:\/\/127\.0\.0\.1:\d+/.exec((await demoOf(host).textContent())!)![0]

  // Only somewhere nearby, and only where there is a demo.
  await demoOf(guest).getByRole('button', { name: "Join someone's demo" }).click()
  const field = demoOf(guest).getByRole('textbox', { name: 'Address of the demo' })
  await field.fill('example.com')
  await field.press('Enter')
  await expect(demoOf(guest).getByRole('alert')).toHaveText(/^Type the address/)
  await field.fill('127.0.0.1:1')
  await field.press('Enter')
  await expect(demoOf(guest).getByRole('alert')).toHaveText(/^No demo answers there/)
  await field.fill(address.replace('http://', ''))
  await field.press('Enter')
  await expect(demoOf(guest)).toContainText("You've joined the demo")

  await signIn(host, 'Alice Archer')
  await host.screenshot({ path: testInfo.outputPath('running.png') })
  await signIn(guest, 'Bob Baker')
  await shareWithBob(host)
  await refresh(guest)
  await openShared(guest, 'Radar plan')
  await expect(shapes(guest)).toHaveCount(1)
  await draw(guest, 'Ellipse', [400, 200], [500, 300])
  await expect(shapes(host)).toHaveCount(2)

  await goHome(host)
  await demoOf(host).getByRole('button', { name: 'Stop the demo' }).click()
  await expect(demoOf(host).getByRole('button', { name: 'Start a demo' })).toBeVisible()
  await expect(sharedIn(host)).toHaveCount(0)
  // It can start again, with nothing in it.
  await demoOf(host).getByRole('button', { name: 'Start a demo' }).click()
  await signIn(host, 'Alice Archer')
  await expect(sharedIn(host)).not.toContainText('Radar plan')
})

test('a browser on another computer takes part, without encryption', async ({ launch, folder }) => {
  // Removing a background takes a while on a slow computer.
  test.setTimeout(60_000)
  const host = await firstPage(await launch(`--user-data-dir=${join(folder, 'host')}`))
  await demoOf(host).getByRole('checkbox', { name: 'Let others on my network' }).check()
  await demoOf(host).getByRole('button', { name: 'Start a demo' }).click()
  await signIn(host, 'Alice Archer')
  const address = /http:\/\/tester\.example:\d+/.exec((await demoOf(host).textContent())!)![0]
  await shareWithBob(host)

  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--host-resolver-rules=MAP tester.example 127.0.0.1'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(address)
    expect(await page.evaluate(() => isSecureContext)).toBe(false)
    await page.getByRole('dialog', { name: 'Tutorial' }).getByRole('button', { name: 'Skip' }).click()
    await signIn(page, 'Bob Baker')
    await openShared(page, 'Radar plan')
    await expect(shapes(page)).toHaveCount(1)
    // A picture needs a fingerprint, which browsers only make for encrypted websites.
    await page.getByLabel('Image files').setInputFiles({ name: 'Mast.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#8EC5E8"/><circle cx="150" cy="100" r="60" fill="#B5651D"/></svg>') })
    await expect(shapes(host)).toHaveCount(2)
    await expect(host.locator('.canvas image')).toHaveCount(1)
    // The website finds the background remover that came with the app.
    const image = page.locator('.canvas image')
    const before = await image.getAttribute('href')
    await page.getByRole('button', { name: 'BG remove' }).click()
    await expect.poll(() => image.getAttribute('href'), { timeout: 20_000 }).not.toBe(before)
    expect(errors).toEqual([])
  } finally {
    await browser.close()
  }
})

test('a demo for one computer says so, and can start again for others', async ({ launch, folder }, testInfo) => {
  const page = await firstPage(await launch(`--user-data-dir=${join(folder, 'host')}`))
  const demo = demoOf(page)
  const choice = (await demo.getByRole('checkbox', { name: 'Let others on my network' }).boundingBox())!
  expect(choice.y).toBeLessThan((await demo.getByRole('button', { name: 'Start a demo' }).boundingBox())!.y)
  await demo.getByRole('button', { name: 'Start a demo' }).click()
  await expect(demo).toContainText('Only this computer can use this demo', { timeout: 20_000 })
  await signIn(page, 'Alice Archer')
  await page.screenshot({ path: testInfo.outputPath('alone.png') })
  await demo.getByRole('button', { name: 'Start again so others can join' }).click()
  await expect(demo).toContainText('Others on your network can join', { timeout: 20_000 })
  await expect(demo).not.toContainText('Only this computer')
  await signIn(page, 'Bob Baker')
})
