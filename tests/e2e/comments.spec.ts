import type { Page } from '@playwright/test'
import { draw, shapes } from './canvas'
import { expect } from './fixtures'
import { closeDialog, invite, share, test } from './server'

test('people talk about a drawing, in the app and on the website', async ({ enter, visit }, testInfo) => {
  const [{ page: alice }, bob] = await Promise.all([enter('Alice Archer'), visit('Bob Baker')])
  await alice.getByRole('button', { name: 'New drawing' }).click()
  await expect(alice.getByRole('button', { name: 'Comments', exact: true })).toHaveCount(0)
  await draw(alice, 'Rectangle', [200, 200], [300, 300])
  await share(alice, 'Radar plan')
  await invite(alice, 'Bob Baker', 'viewer')
  await closeDialog(alice)

  // On what's under the mouse, with someone called by name.
  await alice.getByRole('button', { name: 'Comments', exact: true }).click()
  await alice.getByRole('button', { name: 'Add a comment' }).click()
  await alice.locator('.comment-place').click({ position: await placeIn(alice) })
  await alice.getByRole('textbox', { name: 'Comment' }).fill('Is this the right size, ')
  await alice.getByRole('textbox', { name: 'Comment' }).pressSequentially('@bo')
  await expect(alice.getByRole('option')).toHaveCount(1)
  await alice.keyboard.press('Enter')
  await expect(alice.getByRole('textbox', { name: 'Comment' })).toHaveValue('Is this the right size, @Bob Baker ')
  await alice.keyboard.press('Enter')
  const card = alice.getByRole('region', { name: 'Comment', exact: true })
  await expect(card.locator('li b').filter({ hasText: '@Bob Baker' })).toBeVisible()

  // The bell leads there.
  await bob.evaluate(() => window.dispatchEvent(new Event('focus')))
  await bob.getByRole('button', { name: '1 new mention' }).click()
  await bob.screenshot({ path: testInfo.outputPath('bell.png') })
  await bob.getByRole('dialog', { name: 'Mentions' }).getByRole('button', { name: /Alice Archer in/ }).click()
  const theirs = bob.getByRole('region', { name: 'Comment', exact: true })
  await expect(theirs).toContainText('Is this the right size')
  await bob.getByRole('textbox', { name: 'Reply' }).fill('A bit smaller')
  await bob.keyboard.press('Enter')
  await expect(card).toContainText('A bit smaller')
  await alice.screenshot({ path: testInfo.outputPath('comments.png') })

  // Its mark moves along, for everyone.
  await card.getByRole('button', { name: 'Close comment' }).click()
  const pin = bob.locator('.comment-pin')
  const before = (await pin.boundingBox())!
  const box = (await shapes(alice).first().boundingBox())!
  await alice.mouse.move(box.x + 10, box.y + box.height - 10)
  await alice.mouse.down()
  await alice.mouse.move(box.x + 60, box.y + box.height + 60, { steps: 5 })
  await alice.mouse.up()
  await expect.poll(async () => (await pin.boundingBox())!.x).toBeGreaterThan(before.x + 20)

  await theirs.getByRole('button', { name: 'Resolve' }).click()
  await expect(alice.locator('.comment-pin')).toHaveCount(0)
  await expect(alice.getByText('Resolved (1)')).toBeVisible()
})

/** The middle of the only shape, within the canvas. */
async function placeIn(page: Page) {
  const [shape, area] = [(await shapes(page).first().boundingBox())!, (await page.locator('.comment-place').boundingBox())!]
  return { x: shape.x + shape.width / 2 - area.x, y: shape.y + shape.height / 2 - area.y }
}

test('mentioning someone new shares the drawing with them', async ({ enter }) => {
  const { page } = await enter('Alice Archer')
  await page.getByRole('button', { name: 'New drawing' }).click()
  await draw(page, 'Rectangle', [200, 200], [300, 300])
  await share(page, 'Radar plan')
  await closeDialog(page)
  await shapes(page).first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Comment' }).click()
  const field = page.getByRole('textbox', { name: 'Comment' })
  await field.pressSequentially('@carol')
  await expect(page.getByRole('listbox', { name: 'People to mention' }).getByRole('option')).toContainText('This shares it')
  await page.getByRole('listbox', { name: 'People to mention' }).getByRole('option').click()
  await expect(field).toHaveValue('@Carol Carter ')
  await field.press('Enter')
  await expect(page.locator('.comment-pin')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await expect(page.getByRole('list', { name: 'Shared with' })).toContainText('Carol Carter')
})
