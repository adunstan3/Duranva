import { createHash } from 'node:crypto'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { decodeDrawing } from '../../../src/renderer/src/document/drva'
import { drawing, marked, picture, startServer } from './setup'

let server: Awaited<ReturnType<typeof startServer>>
beforeAll(async () => void (server = await startServer()))
afterAll(() => server.close())

const everyone = () => ({ alice: server.as('alice'), bob: server.as('bob'), carol: server.as('carol'), dave: server.as('dave') })

it('needs a valid sign-in for everything', async () => {
  const { app } = server
  for (const [method, url] of [['GET', '/me'], ['GET', '/drawings'], ['POST', '/drawings'], ['POST', '/people/search'], ['GET', '/folders']] as const) {
    expect((await app.inject({ method, url: `/api${url}` })).statusCode, url).toBe(401)
    expect((await app.inject({ method, url: `/api${url}`, headers: { authorization: 'Bearer alice' } })).statusCode, url).toBe(401)
  }
  expect((await server.as('alice').send('GET', '/me')).body).toEqual({ person: { id: 'alice', name: 'Alice Archer', email: 'alice@example.com' }, accepted: ['UNCLASSIFIED'] })
  expect((await server.as('alice').send('POST', '/people/search', { text: 'bak' })).body).toMatchObject([{ id: 'bob' }])
})

it('lets each role do what it may, and nothing more', async () => {
  const { alice, bob, carol, dave } = everyone()
  const content = drawing()
  const { status, body } = await alice.upload('Radar café', content)
  expect({ status, body }).toMatchObject({ status: 201, body: { name: 'Radar café', role: 'owner', revision: 1, marking: 'UNCLASSIFIED', changedBy: 'Alice Archer' } })
  const at = `/drawings/${body.id}`
  await alice.send('PUT', `${at}/members/bob`, { role: 'editor' })
  await alice.send('PUT', `${at}/members/carol`, { role: 'viewer' })

  // Each action with what viewers, editors and someone without access get. Dave can't even tell that it exists.
  const actions: [Parameters<typeof alice.send>, number, number][] = [
    [['GET', at], 200, 200],
    [['GET', `${at}/content`], 200, 200],
    [['GET', `${at}/members`], 200, 200],
    [['PATCH', at, { name: 'Renamed' }], 403, 200],
    [['PUT', `${at}/pictures/${picture.id}`, picture.content], 403, 204],
    [['GET', `${at}/pictures/${picture.id}`], 200, 200],
    [['GET', `${at}/versions`], 200, 200],
    [['POST', `${at}/versions`, { name: 'Now' }], 403, 204],
    [['POST', `${at}/comments`, { text: 'Hm', anchor: { element: null, x: 0, y: 0, fallback: { x: 1, y: 2 } } }], 201, 201],
    [['GET', `${at}/comments`], 200, 200],
    [['GET', `${at}/people`], 200, 200],
    [['PUT', `${at}/members/dave`, { role: 'viewer' }], 403, 403],
    [['DELETE', `${at}/members/alice`], 403, 403],
    [['POST', `${at}/move`, { folder: null }], 403, 403],
    [['POST', `${at}/restore`], 404, 404],
    [['DELETE', at], 403, 403]
  ]
  for (const [action, asViewer, asEditor] of actions) {
    const label = action.slice(0, 2).join(' ')
    expect((await dave.send(...action)).status, `${label} without access`).toBe(404)
    expect((await carol.send(...action)).status, `${label} as viewer`).toBe(asViewer)
    expect((await bob.send(...action)).status, `${label} as editor`).toBe(asEditor)
  }
  expect((await dave.send('GET', '/drawings')).body).toEqual([])
  expect((await carol.send('GET', '/drawings')).body).toMatchObject([{ name: 'Renamed', role: 'viewer', revision: 1, changedBy: 'Alice Archer' }])
  const downloaded = (await carol.send('GET', `${at}/content`)).body as Buffer
  expect(decodeDrawing(downloaded)).toEqual(decodeDrawing(content))

  // Taking someone's access away works at once.
  expect((await alice.send('DELETE', `${at}/members/bob`)).status).toBe(204)
  expect((await bob.send('GET', `${at}/content`)).status).toBe(404)
  // Anyone can leave by themselves.
  expect((await carol.send('DELETE', `${at}/members/carol`)).status).toBe(204)
  expect((await carol.send('GET', at)).status).toBe(404)
})

it('only takes real pictures, under their own fingerprint', async () => {
  const { alice, bob } = everyone()
  const { id } = (await alice.upload('Pictures')).body
  const put = (who: typeof alice, name: string, content: Uint8Array) => who.send('PUT', `/drawings/${id}/pictures/${name}`, content)
  const text = new TextEncoder().encode('hello')
  expect((await put(alice, createHash('sha256').update(text).digest('hex'), text)).status).toBe(422)
  expect((await put(alice, 'f'.repeat(64), picture.content)).status).toBe(422)
  expect((await put(bob, picture.id, picture.content)).status).toBe(404)
  expect((await put(alice, picture.id, picture.content)).status).toBe(204)
  const answer = await alice.send('GET', `/drawings/${id}/pictures/${picture.id}`)
  expect(answer.headers['content-type']).toBe('application/octet-stream')
  expect(new Uint8Array(answer.body)).toEqual(picture.content)
  expect((await bob.send('GET', `/drawings/${id}/pictures/${picture.id}`)).status).toBe(404)
})

it('shares everything in a folder with its members', async () => {
  const { alice, bob, carol } = everyone()
  const { id: folder } = (await alice.send('POST', '/folders', { name: 'Team' })).body
  await alice.send('PUT', `/folders/${folder}/members/bob`, { role: 'editor' })
  const { id } = (await bob.upload('In the folder', drawing(), folder)).body
  expect((await alice.send('GET', `/drawings/${id}`)).body.role).toBe('owner')
  expect((await bob.send('GET', `/drawings/${id}`)).body.role).toBe('editor')
  expect((await carol.send('GET', `/drawings/${id}`)).status).toBe(404)
  expect((await carol.upload('Not mine', drawing(), folder)).status).toBe(404)

  // The higher of the two roles counts.
  await alice.send('PUT', `/drawings/${id}/members/bob`, { role: 'viewer' })
  expect((await bob.send('GET', `/drawings/${id}`)).body.role).toBe('editor')
  await alice.send('DELETE', `/drawings/${id}/members/bob`)
  // Someone who leaves the team doesn't keep what they made there.
  await alice.send('DELETE', `/folders/${folder}/members/bob`)
  expect((await bob.send('GET', `/drawings/${id}`)).status).toBe(404)

  expect((await alice.send('DELETE', `/folders/${folder}`)).status).toBe(409)
  expect((await alice.send('POST', `/drawings/${id}/move`, { folder: null })).status).toBe(204)
  expect((await alice.send('GET', `/drawings/${id}`)).body).toMatchObject({ folder: null, role: 'owner' })
  expect((await alice.send('DELETE', `/folders/${folder}`)).status).toBe(204)
})

it('always leaves an owner', async () => {
  const { alice, bob } = everyone()
  const { id } = (await alice.upload('Mine')).body
  const { id: folder } = (await alice.send('POST', '/folders', { name: 'Mine' })).body
  for (const at of [`/drawings/${id}`, `/folders/${folder}`]) {
    expect((await alice.send('DELETE', `${at}/members/alice`)).status).toBe(409)
    expect((await alice.send('PUT', `${at}/members/alice`, { role: 'viewer' })).status).toBe(409)
    expect((await alice.send('GET', `${at}/members`)).body).toMatchObject([{ id: 'alice', role: 'owner' }])
    await alice.send('PUT', `${at}/members/bob`, { role: 'owner' })
    expect((await alice.send('DELETE', `${at}/members/alice`)).status).toBe(204)
    expect((await bob.send('GET', `${at}/members`)).body).toMatchObject([{ id: 'bob', role: 'owner' }])
  }
})

it('keeps deleted drawings for their owners for 30 days', async () => {
  const { alice, bob } = everyone()
  const { id } = (await alice.upload('Old')).body
  await alice.send('PUT', `/drawings/${id}/members/bob`, { role: 'editor' })
  expect((await alice.send('DELETE', `/drawings/${id}`)).status).toBe(204)
  expect((await alice.send('GET', `/drawings/${id}/content`)).status).toBe(404)
  const find = async (who: typeof alice) => (await who.send('GET', '/drawings')).body.find((d: { id: string }) => d.id === id)
  expect((await find(alice)).deletedAt).toBeTruthy()
  expect(await find(bob)).toBeUndefined()
  expect((await alice.send('POST', `/drawings/${id}/restore`)).status).toBe(204)
  expect(await find(bob)).toBeTruthy()

  const { database } = server
  const { Drawings } = await import('../../../server/drawings')
  const drawings = new Drawings(database, server.people, [])
  const age = (days: number) => database.query('UPDATE drawings SET deleted_at = now() - make_interval(days => $2) WHERE id = $1', [id, days])
  await age(29)
  await drawings.clearDeleted()
  expect(await find(alice)).toBeTruthy()
  await age(31)
  await drawings.clearDeleted()
  expect(await find(alice)).toBeUndefined()
})

it('refuses every way of bringing in another classification', async () => {
  const { alice } = everyone()
  const section = (editor: Parameters<Parameters<typeof drawing>[0] & object>[0]) => editor.getState().scene.order[0]!
  const refused: [string, Uint8Array, string][] = [
    ['drawing', drawing((e) => e.changeSettings({ marking: marked('SECRET') })), 'This drawing is marked SECRET'],
    ['one that a user made up', drawing((e) => e.changeSettings({ marking: marked('COMPANY ONLY') })), 'is marked COMPANY ONLY'],
    ['CUI until it is allowed', drawing((e) => e.changeSettings({ marking: marked('CUI') })), 'only accepts UNCLASSIFIED'],
    ['none', drawing((e) => e.changeSettings({ marking: null })), 'has no classification'],
    ['section', drawing((e) => e.commit([{ type: 'update', id: section(e), patch: { marking: marked('SECRET') } }])), '“Section 1” is marked SECRET'],
    [
      'older version',
      drawing((e) => {
        e.changeSettings({ marking: marked('SECRET') })
        e.saveVersion('Before')
        e.changeSettings({ marking: marked('UNCLASSIFIED') })
      }),
      'The saved version “Before” is marked SECRET'
    ],
    [
      'section in an older version',
      drawing((e) => {
        e.commit([{ type: 'update', id: section(e), patch: { marking: marked('SECRET') } }])
        e.saveVersion('Before')
        e.commit([{ type: 'update', id: section(e), patch: { marking: null } }])
      }),
      'in the saved version “Before” is marked SECRET'
    ],
    ['not a drawing', new TextEncoder().encode('hello'), 'damaged']
  ]
  for (const [label, content, reason] of refused) {
    const result = await alice.upload('Refused', content)
    expect(result.status, label).toBe(422)
    expect(result.body.message, label).toContain(reason)
  }
  expect((await alice.send('GET', '/drawings')).body.some((d: { name: string }) => d.name === 'Refused')).toBe(false)

  const withCui = await startServer(['UNCLASSIFIED', 'CUI'])
  expect((await withCui.as('alice').upload('Allowed', refused[2]![1])).body.marking).toBe('CUI')
  await withCui.close()
})

it('answers strange requests plainly, and keeps names out of its log', async () => {
  const { alice } = everyone()
  expect((await alice.upload('')).status).toBe(400)
  expect((await alice.upload('x'.repeat(201))).status).toBe(400)
  expect((await alice.send('POST', '/drawings', drawing(), { 'duranva-name': '%' })).status).toBe(400)
  expect((await alice.send('POST', '/drawings', { a: 1 }, { 'duranva-name': 'x' })).status).toBe(415)
  expect((await alice.send('GET', "/drawings/1' OR '1'='1")).status).toBe(404)
  const { id } = (await alice.upload('Project Bluebird')).body
  expect((await alice.send('PUT', `/drawings/${id}/members/bob`, { role: 'king' })).status).toBe(400)
  expect((await alice.send('PUT', `/drawings/${id}/members/nobody`, { role: 'viewer' })).status).toBe(422)
  const { rows } = await server.database.query<{ action: string }>('SELECT * FROM activity')
  expect(new Set(rows.map((row) => row.action))).toEqual(
    new Set(['create', 'read', 'rename', 'share', 'unshare', 'move', 'delete', 'restore', 'save version', 'comment', 'refused', 'create folder', 'delete folder'])
  )
  expect(JSON.stringify(rows)).not.toContain('Bluebird')
})

it('takes the versions in a file along, and clears the ones without a name after a while', async () => {
  const { alice } = everyone()
  const content = drawing((e) => {
    e.saveVersion('First')
    e.addShape('ellipse', { x: 0, y: 1000, width: 50, height: 50 })
  })
  const { id } = (await alice.upload('With history', content)).body
  const at = `/drawings/${id}/versions`
  const [first] = (await alice.send('GET', at)).body
  expect(first).toMatchObject({ name: 'First', isAutomatic: false, marking: 'UNCLASSIFIED' })
  expect(Object.keys((await alice.send('GET', `${at}/${first.id}`)).body.elements)).toHaveLength(1)

  await alice.send('POST', at, { name: 'Before going back', isAutomatic: true })
  await alice.send('POST', at, { name: 'To name', isAutomatic: true })
  // The same state isn't kept twice.
  expect((await alice.send('GET', at)).body).toHaveLength(2)
  await server.database.query("UPDATE versions SET time = now() - interval '91 days'")
  await server.app.close()
  server = await startServer(undefined, server.database)
  expect((await server.as('alice').send('GET', at)).body).toMatchObject([{ name: 'First' }])
})
