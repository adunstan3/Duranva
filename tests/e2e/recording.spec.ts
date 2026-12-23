import { readdir, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { drag } from './canvas'
import { chooseFile, expect, firstPage, kill, test } from './fixtures'

/** The clock waits for the first picture, which takes a while on a busy computer. */
const patient = { timeout: 15_000 }

test('records the window, and keeps the video until it is saved', async ({ app, page, folder }, testInfo) => {
  await page.getByRole('button', { name: 'Record', exact: true }).click()
  const stop = page.getByRole('button', { name: 'Stop recording' })
  await expect(stop).toContainText('0:01', patient)
  await page.keyboard.press('r')
  await drag(page, [300, 200], [500, 350])
  await expect(stop).toContainText('0:03', patient)
  await page.screenshot({ path: testInfo.outputPath('recording.png') })

  await chooseFile(app, null)
  await stop.click()
  const notice = page.getByRole('alert', { name: 'Recording' })
  await expect(notice).toContainText("isn't saved yet")

  const [name] = await readdir(join(folder, 'profile', 'recordings'))
  const target = join(folder, `video.${name!.split('.').at(-1)}`)
  await chooseFile(app, target)
  await notice.getByRole('button', { name: 'Save video', exact: true }).click()
  await expect(notice).toHaveCount(0)
  expect(await readdir(join(folder, 'profile', 'recordings'))).toEqual([])
  expect((await stat(target)).size).toBeGreaterThan(5_000)

  // The finished file has to play, at the window's shape. A hidden window of its own opens it,
  // because the app's page isn't allowed to load media.
  const player = join(folder, 'player.html')
  await writeFile(player, `<body style="margin:0"><video muted preload="auto" src="${basename(target)}" style="width:100%">`)
  const { width, height, frame } = await app.evaluate(async ({ BrowserWindow }, path) => {
    const player = new BrowserWindow({ show: false, width: 1280, height: 720, webPreferences: { offscreen: true } })
    await player.loadFile(path)
    const size = (await player.webContents.executeJavaScript(`new Promise((resolve, reject) => {
      const video = document.querySelector('video')
      video.onerror = () => reject(new Error(video.error.message))
      video.onseeked = () => setTimeout(() => resolve({ width: video.videoWidth, height: video.videoHeight }), 300)
      video.pause()
      video.currentTime = 2.5
    })`)) as { width: number; height: number }
    const frame = (await player.webContents.capturePage()).toPNG().toString('base64')
    player.destroy()
    return { ...size, frame }
  }, player)
  const shape = await page.evaluate(() => innerWidth / innerHeight)
  expect(Math.abs(width / height - shape)).toBeLessThan(0.05)
  await writeFile(testInfo.outputPath('frame.png'), Buffer.from(frame, 'base64'))
})

test('keeps a recording through a crash', async ({ launch }) => {
  const app = await launch()
  const page = await firstPage(app)
  await page.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Stop recording' })).toContainText('0:03', patient)
  await kill(app)
  const next = await firstPage(await launch())
  await expect(next.getByRole('alert', { name: 'Recording' })).toContainText("isn't saved yet")
})
