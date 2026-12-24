import { afterAll, beforeAll, expect, it } from 'vitest'
import type { Mention, Thread } from '../../../src/shared/sharing'
import { startServer } from './setup'

let server: Awaited<ReturnType<typeof startServer>>
beforeAll(async () => void (server = await startServer()))
afterAll(() => server.close())

const everyone = () => ({ alice: server.as('alice'), bob: server.as('bob'), carol: server.as('carol'), dave: server.as('dave') })
const spot = { element: null, x: 0, y: 0, fallback: { x: 10, y: 20 } }

async function shared() {
  const people = everyone()
  const { id } = (await people.alice.upload('Radar plan')).body
  await people.alice.send('PUT', `/drawings/${id}/members/bob`, { role: 'editor' })
  await people.alice.send('PUT', `/drawings/${id}/members/carol`, { role: 'viewer' })
  return { ...people, id, at: `/drawings/${id}/comments` }
}

it('tells people where they were mentioned, but nobody without access', async () => {
  const { alice, bob, carol, dave, id, at } = await shared()
  const thread = (await alice.send('POST', at, { text: ' Is this right, @Bob Baker? ', mentions: ['bob', 'dave', 'alice', 'nobody'], anchor: spot })).body.id
  const mentions = async (who: typeof bob) => (await who.send('GET', '/mentions')).body as Mention[]
  expect(await mentions(bob)).toMatchObject([{ thread, drawing: id, name: 'Radar plan', person: 'Alice Archer', text: 'Is this right, @Bob Baker?', isSeen: false }])
  expect(await mentions(dave)).toEqual([])
  expect(await mentions(alice)).toEqual([])
  await carol.send('POST', `${at}/${thread}/replies`, { text: 'Yes, @Alice Archer', mentions: ['alice'] })
  expect(await mentions(alice)).toMatchObject([{ thread, person: 'Carol Carter' }])
  const [found] = (await bob.send('GET', at)).body as Thread[]
  expect(found!.comments.map(({ text, person, mentions }) => [text, person.id, mentions.map(({ id }) => id)])).toEqual([
    ['Is this right, @Bob Baker?', 'alice', ['bob']],
    ['Yes, @Alice Archer', 'carol', ['alice']]
  ])

  await bob.send('POST', '/mentions/seen', { thread })
  expect(await mentions(bob)).toMatchObject([{ isSeen: true }])
  expect(await mentions(alice)).toMatchObject([{ isSeen: false }])
  await alice.send('POST', '/mentions/seen', { thread: null })
  expect(await mentions(alice)).toMatchObject([{ isSeen: true }])
  // Not once the drawing is out of reach.
  await alice.send('DELETE', `/drawings/${id}/members/bob`)
  expect(await mentions(bob)).toEqual([])
})

it('lets people take back only what they said', async () => {
  const { alice, bob, carol, at } = await shared()
  const add = async (who: typeof bob, text: string) => (await who.send('POST', at, { text, anchor: spot })).body.id as string
  const first = await add(carol, 'Mine')
  expect((await bob.send('DELETE', `${at}/${first}`)).status).toBe(403)
  await bob.send('POST', `${at}/${first}/replies`, { text: 'An answer' })
  expect((await carol.send('DELETE', `${at}/${first}`)).status).toBe(409)
  const reply = ((await bob.send('GET', at)).body as Thread[])[0]!.comments[1]!.id
  expect((await bob.send('DELETE', `${at}/${reply}`)).status).toBe(204)
  expect((await carol.send('DELETE', `${at}/${first}`)).status).toBe(204)
  const second = await add(bob, 'Another')
  expect((await alice.send('DELETE', `${at}/${second}`)).status).toBe(204)
  expect((await alice.send('GET', at)).body).toEqual([])
})

it('opens a resolved conversation again when someone answers', async () => {
  const { alice, carol, at } = await shared()
  const { id } = (await alice.send('POST', at, { text: 'Done?', anchor: spot })).body
  const isResolved = async () => ((await alice.send('GET', at)).body as Thread[])[0]!.isResolved
  expect((await carol.send('PUT', `${at}/${id}/resolved`, { isResolved: true })).status).toBe(204)
  expect(await isResolved()).toBe(true)
  await carol.send('POST', `${at}/${id}/replies`, { text: 'Not yet' })
  expect(await isResolved()).toBe(false)
})

it('refuses what makes no sense, and keeps the words out of its log', async () => {
  const { alice, dave, at } = await shared()
  for (const body of [{ text: ' ', anchor: spot }, { text: 'x'.repeat(5001), anchor: spot }, { text: 'Hm' }, { text: 'Hm', anchor: { ...spot, x: 'left' } }]) expect((await alice.send('POST', at, body)).status).toBe(400)
  const { id } = (await alice.send('POST', at, { text: 'Bluebird', anchor: spot })).body
  expect((await dave.send('POST', `${at}/${id}/replies`, { text: 'Hi' })).status).toBe(404)
  // A thread of another drawing.
  const other = await shared()
  expect((await alice.send('POST', `${other.at}/${id}/replies`, { text: 'Hi' })).status).toBe(404)
  expect((await alice.send('DELETE', `${other.at}/${id}`)).status).toBe(404)
  expect(JSON.stringify((await server.database.query('SELECT * FROM activity')).rows)).not.toContain('Bluebird')
})
