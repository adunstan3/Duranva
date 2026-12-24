import { randomUUID } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { Drawings } from '../../../server/drawings'
import { decodeDrawing, encodeDrawing } from '../../../src/renderer/src/document/drva'
import { addAsset, getAsset } from '../../../src/renderer/src/document/assets'
import { Editor } from '../../../src/renderer/src/editor/editor'
import { sceneOfDocument, type LiveDocument } from '../../../src/renderer/src/live/change'
import { LiveDrawing, type Link } from '../../../src/renderer/src/live/drawing'
import type { FromServer } from '../../../src/renderer/src/live/messages'
import type { Scene } from '../../../src/renderer/src/scene/model'
import type { VersionInfo } from '../../../src/shared/sharing'
import { randomFrom } from '../live/random'
import { drawing, marked, picture, startServer } from './setup'

type Server = Awaited<ReturnType<typeof startServer>>
let server: Server
let port: number
const open: { close(): void }[] = []

async function listen(): Promise<void> {
  await server.app.listen({ host: '127.0.0.1', port: port || 0 })
  port = (server.app.server.address() as AddressInfo).port
}
beforeEach(async () => {
  port = 0
  server = await startServer(['UNCLASSIFIED', 'CUI'])
  await listen()
})
afterEach(async () => {
  for (const each of open.splice(0)) each.close()
  await server.close()
})

/** Someone at work, with everything the app has except its interface. */
async function join(person: string, id: string) {
  const token = server.people.signIn(person)!
  const { send } = server.as(person)
  const sockets = new Map<string, WebSocket>()
  const answer = async <T>(request: ReturnType<typeof send>) => {
    const { status, body } = await request
    return status < 300 ? { ok: true as const, value: body as T } : { ok: false as const, status, message: body.message as string }
  }
  let isCut = false
  const link: Link = {
    connect(key, opening) {
      if (isCut) return void setTimeout(() => live.receive(key, { type: 'closed' }))
      const socket = new WebSocket(`ws://127.0.0.1:${port}/api/live`)
      sockets.set(key, socket)
      socket.on('open', () => socket.send(JSON.stringify({ ...opening, token })))
      socket.on('message', (data) => live.receive(key, JSON.parse(String(data)) as FromServer))
      socket.on('error', () => {})
      socket.on('close', () => live.receive(key, { type: 'closed' }))
    },
    send: (key, message) => sockets.get(key)?.send(JSON.stringify(message)),
    disconnect: (key) => sockets.get(key)?.close(),
    readPicture: (drawing, id) => answer(send('GET', `/drawings/${drawing}/pictures/${id}`)),
    addPicture: (drawing, id, content) => answer(send('PUT', `/drawings/${drawing}/pictures/${id}`, content))
  }
  const editor = new Editor()
  const said: string[] = []
  const heard = { count: 0 }
  const live = new LiveDrawing(id, link, {
    onScene: (scene) => editor.receive(scene),
    onInfo: ({ role }) => editor.setLimits({ isReadOnly: role === 'viewer', accepted: live.accepted }),
    onStatus: () => {},
    onComments: () => heard.count++,
    onRefused: (message) => said.push(message),
    onEnded: (message) => said.push(message)
  })
  open.push(live)
  const problem = await live.open()
  if (!problem) editor.load(live.scene, { isReadOnly: live.info.role === 'viewer', accepted: live.accepted }, live)
  const cut = (value: boolean) => {
    isCut = value
    if (value) for (const socket of sockets.values()) socket.terminate()
  }
  return { live, editor, said, heard, problem, cut, scene: () => editor.getState().scene }
}

const until = async (check: () => boolean, what = 'it') => {
  for (const end = Date.now() + 8000; !check(); await new Promise((next) => setTimeout(next, 5))) if (Date.now() > end) throw new Error(`${what} didn't happen`)
}
type Someone = Awaited<ReturnType<typeof join>>
/** Everything has arrived everywhere. */
async function quiet(...people: Someone[]): Promise<void> {
  await until(() => people.every(({ live }) => live.isStored && !live.isOffline), 'Storing')
  await until(() => people.every(({ scene }) => JSON.stringify(plain(scene())) === JSON.stringify(plain(people[0]!.scene()))), 'Being the same')
}
const plain = ({ elements, order, settings }: Scene) => ({ elements: order.map((id) => elements[id]), settings })
const rectangle = (x: number) => ({ x, y: 1000, width: 50, height: 50 })

async function shared(roles: Record<string, string> = { bob: 'editor' }, content = drawing()): Promise<string> {
  const alice = server.as('alice')
  const { id } = (await alice.upload('Shared', content)).body
  for (const [person, role] of Object.entries(roles)) await alice.send('PUT', `/drawings/${id}/members/${person}`, { role })
  return id
}

// Many changes, so it needs longer than the usual five seconds on a busy computer.
it('shows everyone the same, whatever they do at the same time', { timeout: 30_000 }, async () => {
  const id = await shared({ bob: 'editor', carol: 'editor' })
  const people = [await join('alice', id), await join('bob', id), await join('carol', id)]
  const random = randomFrom(Number(process.env.SEED ?? 7))
  for (let i = 0; i < 240; i++) {
    const { editor, scene, cut } = people[random(3)]!
    const { order } = scene()
    const box = () => ({ x: random(3000), y: random(3000), width: 50 + random(300), height: 50 + random(300) })
    // Now and then someone is away for a while.
    const acts = [
      () => editor.addShape('rectangle', box()),
      () => editor.addShape('ellipse', box()),
      () => editor.addShape('section', box()),
      () => editor.deleteSelection(),
      () => editor.groupSelection(),
      () => editor.ungroupSelection(),
      () => editor.arrangeSelection((['front', 'back', 'forward', 'backward'] as const)[random(4)]!),
      () => editor.undo(),
      () => editor.redo(),
      () => {
        if (order[0]) editor.startEditing(order[random(order.length)]!)
        editor.setEditingText(`words ${i}`)
        editor.finishEditing()
      },
      () => editor.styleSelection({ fill: `#${String(random(999999)).padStart(6, '0')}` }),
      () => editor.addLayerSet(),
      () => editor.moveSelection({ x: random(200) - 100, y: random(200) - 100 }),
      () => cut(random(2) === 0)
    ]
    editor.select(order.filter(() => random(order.length) < 2))
    acts[random(acts.length)]!()
    if (random(3) === 0) await new Promise((next) => setTimeout(next, random(12)))
  }
  for (const { cut } of people) cut(false)
  await quiet(...people)
  expect(people[0]!.scene().order.length).toBeGreaterThan(5)
  const file = decodeDrawing((await server.as('alice').send('GET', `/drawings/${id}/content`)).body)
  expect(plain(file)).toEqual(plain(people[0]!.scene()))
  const late = await join('bob', id)
  expect(plain(late.scene())).toEqual(plain(people[0]!.scene()))
})

it('undoes only your own work', async () => {
  const id = await shared()
  const [alice, bob] = [await join('alice', id), await join('bob', id)]
  alice.editor.addShape('rectangle', rectangle(0))
  await quiet(alice, bob)
  bob.editor.addShape('ellipse', rectangle(200))
  await quiet(alice, bob)
  alice.editor.undo()
  await quiet(alice, bob)
  expect(Object.values(bob.scene().elements).map((e) => e.kind).toSorted()).toEqual(['ellipse', 'section'])
  expect(bob.editor.getState().canUndo).toBe(true)
  alice.editor.redo()
  await quiet(alice, bob)
  expect(bob.scene().order).toHaveLength(3)
})

it('loses nothing when the connection or the server goes away', async () => {
  const id = await shared()
  const [alice, bob] = [await join('alice', id), await join('bob', id)]
  alice.cut(true)
  await until(() => alice.live.isOffline)
  alice.editor.addShape('rectangle', rectangle(0))
  bob.editor.addShape('ellipse', rectangle(200))
  expect(alice.live.isStored).toBe(false)
  alice.cut(false)
  await quiet(alice, bob)
  expect(alice.scene().order).toHaveLength(3)

  // Stops without storing what it had, as in a crash.
  const { database, people } = server
  const save = database.query.bind(database)
  database.query = ((text: string, ...rest: []) => (text.startsWith('UPDATE drawings SET document') ? Promise.reject(new Error('Pretend crash')) : save(text, ...rest))) as typeof database.query
  bob.editor.addShape('triangle', rectangle(400))
  await until(() => alice.scene().order.length === 4)
  await server.app.close()
  const isWaiting = !bob.live.isStored
  database.query = save
  server = await startServer(['UNCLASSIFIED', 'CUI'], database, people)
  await listen()
  expect(isWaiting).toBe(true)
  await quiet(alice, bob)
  expect(alice.scene().order).toHaveLength(4)
})

it('refuses other classifications, whatever the app says', async () => {
  const id = await shared()
  const [alice, bob] = [await join('alice', id), await join('bob', id)]
  // An app that doesn't check by itself.
  alice.editor.setLimits({ isReadOnly: false, accepted: null })
  const section = alice.scene().order[0]!
  const tries: (() => void)[] = [
    () => alice.editor.changeSettings({ marking: marked('SECRET') }),
    () => alice.editor.commit([{ type: 'update', id: section, patch: { marking: marked('SECRET') } }])
  ]
  for (const [i, attempt] of tries.entries()) {
    attempt()
    await until(() => alice.said.length === i + 1)
    expect(alice.said[i]).toContain('is marked SECRET')
    await quiet(alice, bob)
    expect(JSON.stringify(alice.scene())).not.toContain('SECRET')
  }
  alice.editor.changeSettings({ marking: marked('CUI') })
  await quiet(alice, bob)
  expect((await server.as('bob').send('GET', `/drawings/${id}`)).body.marking).toBe('CUI')
  const { rows } = await server.database.query<{ action: string }>("SELECT action FROM activity WHERE action = 'refused'")
  expect(rows).toHaveLength(2)
})

it('lets people work on the classified samples of a demo, without letting anything else in', async () => {
  await server.close()
  server = await startServer(['UNCLASSIFIED'], undefined, undefined, ['UNCLASSIFIED', 'CUI', 'SECRET'])
  port = 0
  await listen()
  const secret = drawing((editor) => editor.changeSettings({ marking: marked('SECRET') }))
  expect((await server.as('alice').upload('Secret', secret)).status).toBe(422)

  const { database, people } = server
  const alicePerson = (await people.identify(people.signIn('alice')!))!
  const drawings = new Drawings(database, people, ['UNCLASSIFIED', 'SECRET'])
  await drawings.remember(alicePerson)
  const { id } = await drawings.create(alicePerson, 'Sample', secret, null)
  const alice = await join('alice', id)
  expect(alice.live.accepted).toEqual(['UNCLASSIFIED', 'SECRET'])
  const section = alice.scene().order[0]!
  alice.editor.addShape('rectangle', rectangle(0))
  alice.editor.commit([{ type: 'update', id: section, patch: { marking: marked('UNCLASSIFIED') } }])
  await quiet(alice)
  expect(alice.said).toEqual([])
  // One that this drawing doesn't have.
  alice.editor.setLimits({ isReadOnly: false, accepted: null })
  alice.editor.commit([{ type: 'update', id: section, patch: { marking: marked('CUI') } }])
  await until(() => alice.said.length === 1)
  expect(alice.said[0]).toContain('is marked CUI')

  // Any other drawing stays as strict as before.
  const other = await join('alice', await shared({}))
  expect(other.live.accepted).toEqual(['UNCLASSIFIED'])
  other.editor.setLimits({ isReadOnly: false, accepted: null })
  other.editor.changeSettings({ marking: marked('SECRET') })
  await until(() => other.said.length === 1)
  expect(other.said[0]).toContain('is marked SECRET')
})

it('follows changes to who may do what at once', async () => {
  const id = await shared({ bob: 'viewer' })
  const [alice, bob] = [await join('alice', id), await join('bob', id)]
  const before = bob.scene().order.length
  // An app that lets a viewer draw.
  bob.editor.setLimits({ isReadOnly: false, accepted: null })
  bob.editor.addShape('ellipse', rectangle(0))
  await until(() => bob.said.length === 1)
  expect(bob.said[0]).toContain('only look')
  await quiet(alice, bob)
  expect(alice.scene().order).toHaveLength(before)

  const owner = server.as('alice')
  await owner.send('PUT', `/drawings/${id}/members/bob`, { role: 'editor' })
  await owner.send('PATCH', `/drawings/${id}`, { name: 'Renamed' })
  await until(() => bob.live.info.role === 'editor' && bob.live.info.name === 'Renamed')
  bob.editor.addShape('ellipse', rectangle(0))
  await quiet(alice, bob)
  expect(alice.scene().order).toHaveLength(before + 1)

  await owner.send('DELETE', `/drawings/${id}/members/bob`)
  await until(() => bob.said.length === 2)
  expect(bob.said[1]).toContain('no longer shared with you')
  alice.editor.addShape('ellipse', rectangle(100))
  await until(() => alice.live.isStored)
  expect(bob.scene().order).toHaveLength(before + 1)
  expect((await join('bob', id)).problem).toContain("isn't shared with you")
  expect((await join('dave', id)).problem).toContain("isn't shared with you")

  await owner.send('DELETE', `/drawings/${id}`)
  await until(() => alice.said.length === 1)
})

it('brings pictures along, and shows who is where', async () => {
  const id = await shared()
  const [alice, bob] = [await join('alice', id), await join('bob', id)]
  await until(() => alice.live.getPeople().length === 1)
  expect(bob.live.getPeople()).toMatchObject([{ person: 'alice', name: 'Alice Archer' }])
  bob.live.show({ cursor: { x: 3, y: 4 }, selection: ['a'] })
  await until(() => alice.live.getPeople()[0]?.cursor?.x === 3)
  expect(alice.live.getPeople()[0]!.selection).toEqual(['a'])

  await addAsset(new Uint8Array(picture.content))
  expect(getAsset(picture.id)).toBeTruthy()
  alice.editor.addImages([{ asset: picture.id, name: 'Dot', width: 10, height: 10 }])
  await quiet(alice, bob)
  expect(new Uint8Array((await server.as('bob').send('GET', `/drawings/${id}/pictures/${picture.id}`)).body)).toEqual(picture.content)
  bob.live.close()
  await until(() => alice.live.getPeople().length === 0)
})

it('hangs up on anyone without a sign-in, and on nonsense', async () => {
  const id = await shared()
  const ask = (path: string, ...messages: string[]) =>
    new Promise<string>((resolve) => {
      const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
      let heard = ''
      socket.on('open', () => messages.forEach((message) => socket.send(message)))
      socket.on('message', (data) => (heard += String(data)))
      socket.on('error', () => {})
      socket.on('close', () => resolve(heard))
    })
  const opening = { type: 'open', drawing: id, client: randomUUID(), version: 1 }
  expect(await ask('/api/live', JSON.stringify({ ...opening, token: 'alice' }))).toContain('signed-out')
  expect(await ask('/api/live', JSON.stringify(opening))).toContain('failed')
  expect(await ask('/api/live', '{"type":"change","number":1}')).toContain('failed')
  expect(await ask('/api/live', 'null')).toContain('failed')
  expect(await ask('/api/live', '{')).toContain('failed')
  const token = server.people.signIn('alice')
  expect(await ask('/api/live', JSON.stringify({ ...opening, token, version: 0 }))).toContain('Update Duranva')
  expect(await ask('/api/live', JSON.stringify({ ...opening, token }), '{"type":"change","number":"x"}')).toContain('failed')
  expect(await ask('/elsewhere')).toBe('')
})

/** Someone comes back later. */
const later = (minutes: number) => vi.spyOn(Date, 'now').mockReturnValue(Date.now() + minutes * 60_000)

it('keeps how a drawing was before the first change after a break', async () => {
  const id = await shared()
  const versions = async () => (await server.as('bob').send('GET', `/drawings/${id}/versions`)).body as VersionInfo[]
  const [alice, bob] = [await join('alice', id), await join('bob', id)]
  const uploaded = alice.scene()
  alice.editor.addShape('ellipse', rectangle(0))
  alice.editor.addShape('ellipse', rectangle(100))
  await quiet(alice, bob)
  const [first, ...others] = await versions()
  expect(others).toEqual([])
  expect(first).toMatchObject({ name: null, isAutomatic: true, person: 'Alice Archer' })
  const document = (await server.as('bob').send('GET', `/drawings/${id}/versions/${first!.id}`)).body as LiveDocument
  expect(plain(sceneOfDocument(document))).toEqual(plain(uploaded))

  // Also when everyone has left in between.
  for (const { live } of [alice, bob]) live.close()
  later(31)
  const again = await join('bob', id)
  const before = again.scene()
  again.editor.addShape('rectangle', rectangle(200))
  await quiet(again)
  const [latest, ...older] = await versions()
  expect(older).toHaveLength(1)
  expect(plain(sceneOfDocument((await server.as('bob').send('GET', `/drawings/${id}/versions/${latest!.id}`)).body as LiveDocument))).toEqual(plain(before))
  vi.restoreAllMocks()
})

it('goes back to a version for everyone, which can be undone', async () => {
  const id = await shared()
  const [alice, bob] = [await join('alice', id), await join('bob', id)]
  const at = `/drawings/${id}/versions`
  const { send } = server.as('alice')
  const before = plain(alice.scene())
  // What people see counts, also if it isn't stored yet.
  alice.editor.addShape('ellipse', rectangle(0))
  await until(() => !alice.live.hasUnsent)
  expect((await send('POST', at, { name: 'With a circle' })).status).toBe(204)
  bob.editor.deleteSelection()
  bob.editor.select([...bob.scene().order])
  bob.editor.deleteSelection()
  await quiet(alice, bob)
  expect(bob.scene().order).toEqual([])
  const version = ((await send('GET', at)).body as VersionInfo[]).find(({ name }) => name === 'With a circle')!
  alice.editor.goBackTo(await alice.live.sceneOf((await send('GET', `${at}/${version.id}`)).body as LiveDocument))
  await quiet(alice, bob)
  expect(plain(bob.scene()).elements).toHaveLength(before.elements.length + 1)
  alice.editor.undo()
  await quiet(alice, bob)
  expect(bob.scene().order).toEqual([])
})

it('keeps the pictures of a version until it is deleted', async () => {
  const id = await shared()
  const alice = await join('alice', id)
  await addAsset(new Uint8Array(picture.content))
  alice.editor.addImages([{ asset: picture.id, name: 'Dot', width: 10, height: 10 }])
  await quiet(alice)
  const { send } = server.as('alice')
  const at = `/drawings/${id}`
  await send('POST', `${at}/versions`, { name: 'With a picture' })
  alice.editor.deleteSelection()
  await quiet(alice)
  alice.live.close()
  const pictures = async () => (await server.database.query('SELECT id FROM pictures WHERE drawing_id = $1', [id])).rows.length
  await new Promise((next) => setTimeout(next, 300))
  expect(await pictures()).toBe(1)
  const versions = (await send('GET', `${at}/versions`)).body as VersionInfo[]
  for (const version of versions) expect((await send('DELETE', `${at}/versions/${version.id}`)).status).toBe(204)
  expect(await pictures()).toBe(0)
})

it('keeps a comment where its element was', async () => {
  const id = await shared()
  const [alice, bob] = [await join('alice', id), await join('bob', id)]
  alice.editor.addShape('ellipse', { x: 100, y: 1000, width: 200, height: 100 })
  const [ellipse] = alice.editor.getState().selection
  await quiet(alice, bob)
  const at = `/drawings/${id}/comments`
  const { send } = server.as('bob')
  await send('POST', at, { text: 'Too big', anchor: { element: ellipse, x: 0.5, y: 1, fallback: { x: 0, y: 0 } } })
  await until(() => alice.heard.count === 1 && bob.heard.count === 1, 'Hearing about it')
  alice.editor.deleteSelection()
  await until(() => bob.heard.count === 2, 'Hearing that it moved')
  expect((await send('GET', at)).body).toMatchObject([{ anchor: { element: ellipse, fallback: { x: 200, y: 1100 } } }])
})

it('gives everyone in a drawing a colour of their own, which stays the same', async () => {
  const id = await shared({ bob: 'editor', carol: 'viewer', dave: 'editor' })
  const everyone = ['dave', 'alice', 'carol', 'bob']
  const people: Someone[] = []
  for (const person of everyone) people.push(await join(person, id))
  const colours = () => Object.fromEntries(people[1]!.live.getPeople().map(({ person, colour }) => [person, colour]))
  await until(() => people[1]!.live.getPeople().length === 3, 'Joining')
  expect(colours()).toEqual({ dave: 0, carol: 2, bob: 3 })
  // Coming back, or having it open twice, changes nothing.
  people[0]!.live.close()
  await until(() => people[1]!.live.getPeople().length === 2, 'Leaving')
  await Promise.all([join('dave', id), join('bob', id)])
  await until(() => people[1]!.live.getPeople().length === 4, 'Coming back')
  expect(colours()).toEqual({ dave: 0, carol: 2, bob: 3 })
  // Comments have the same colours.
  await server.as('bob').send('POST', `/drawings/${id}/comments`, { text: 'Hello', mentions: [], anchor: { element: null, x: 0, y: 0, fallback: { x: 0, y: 0 } } })
  expect((await server.as('alice').send('GET', `/drawings/${id}/comments`)).body[0].comments[0].person).toEqual({ id: 'bob', name: 'Bob Baker', colour: 3 })
})

it('shows a drag to the others while it happens, without changing the drawing', async () => {
  const id = await shared({ bob: 'editor', carol: 'viewer' })
  const [alice, bob, carol] = [await join('alice', id), await join('bob', id), await join('carol', id)]
  alice.editor.addShape('rectangle', rectangle(0))
  await quiet(alice, bob, carol)
  const [shape] = alice.editor.getState().selection as [string]
  const before = bob.scene()
  alice.live.show({ moving: { [shape]: { x: 300, y: 1100 } } })
  await until(() => bob.live.getMoving()[shape]?.x === 300, 'Seeing the drag')
  expect(bob.live.getMoving()).toEqual({ [shape]: { x: 300, y: 1100 } })
  expect(bob.scene()).toBe(before)

  // Only places arrive, only of what's there, and only from people who can edit.
  const strange = { [shape]: { x: 5, y: 'far', width: -4, text: 'secret', marking: { text: 'SECRET' }, points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] }, nothing: { x: 1 }, __proto__: { x: 1 } }
  alice.live.show({ moving: strange as never })
  await until(() => bob.live.getMoving()[shape]?.x === 5, 'Seeing the next one')
  expect(bob.live.getMoving()).toEqual({ [shape]: { x: 5 } })
  carol.live.show({ moving: { [shape]: { x: 900 } }, cursor: { x: 1, y: 2 } })
  await until(() => bob.live.getPeople().some(({ cursor }) => cursor?.y === 2), 'Seeing the cursor')
  expect(bob.live.getMoving()).toEqual({ [shape]: { x: 5 } })

  // It's over when they let go, or when they're gone.
  alice.live.show({ moving: {} })
  await until(() => Object.keys(bob.live.getMoving()).length === 0, 'Letting go')
  alice.live.show({ moving: { [shape]: { x: 50 } } })
  await until(() => bob.live.getMoving()[shape]?.x === 50, 'Dragging again')
  alice.cut(true)
  await until(() => Object.keys(bob.live.getMoving()).length === 0, 'Leaving')
  expect(bob.scene()).toBe(before)
})

it('sends moves in a drawing from before classifications', async () => {
  const withoutMarkings = (scene: Scene): Scene => ({
    ...scene,
    elements: Object.fromEntries(Object.entries(scene.elements).map(([id, element]) => [id, { ...element, marking: undefined } as never]))
  })
  const id = await shared({ bob: 'editor' }, encodeDrawing(withoutMarkings(decodeDrawing(drawing((editor) => editor.addShape('rectangle', rectangle(0)))))))
  const [alice, bob] = [await join('alice', id), await join('bob', id)]
  // One that was put on a server by an older version can still be without them.
  alice.editor.load(withoutMarkings(alice.scene()), { isReadOnly: false, accepted: alice.live.accepted }, alice.live)
  const shape = alice.scene().order.find((each) => alice.scene().elements[each]!.kind === 'rectangle')!
  alice.editor.commit([{ type: 'update', id: shape, patch: { x: 400 } }])
  await until(() => bob.scene().elements[shape]!.x === 400, 'Seeing the move')
})
