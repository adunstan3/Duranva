import type { IncomingMessage } from 'node:http'
import fastify, { type FastifyInstance, type FastifyRequest } from 'fastify'
import type { Anchor } from '../src/shared/sharing'
import { Comments } from './comments'
import type { Database } from './database'
import { Drawings } from './drawings'
import { Live } from './live'
import type { People, Person } from './people'
import { Problem } from './problem'
import { isRole } from './roles'
import { addWebsite } from './website'

export interface Options {
  readonly database: Database
  readonly people: People
  /** The classifications that may be on this server, in capitals. */
  readonly accepted: readonly string[]
  /**
   * Others that the samples of a demo use, from lowest to highest. Nobody can bring them in, but a
   * drawing that already has one can be worked on. Only the local server gives this.
   */
  readonly kept?: readonly string[]
  /** The folder with the built website, if this serves one. */
  readonly website?: string
}

const maximumUpload = 64 * 1024 * 1024
const maximumName = 200
const longestComment = 5000
const mostMentions = 100
const mostArranged = 5000

declare module 'fastify' {
  interface FastifyRequest {
    person: Person
  }
}

type WithId = { Params: { id: string } }
type WithPicture = { Params: { id: string; picture: string } }
type WithVersion = { Params: { id: string; version: string } }
type WithComment = { Params: { id: string; comment: string } }
type WithMember = { Params: { id: string; person: string } }

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const fieldsOf = (request: FastifyRequest) => (typeof request.body === 'object' && request.body !== null ? request.body : {}) as Record<string, unknown>

function nameFrom(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : ''
  if (!name || name.length > maximumName) throw new Problem(400, `Give it a name of up to ${maximumName} letters.`)
  return name
}

function folderFrom(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string' || !uuid.test(value)) throw new Problem(400, "That isn't a folder.")
  return value
}

function wordsFrom(request: FastifyRequest): { text: string; mentions: string[] } {
  const { text, mentions } = fieldsOf(request)
  const words = typeof text === 'string' ? text.trim() : ''
  if (!words || words.length > longestComment) throw new Problem(400, `Write a comment of up to ${longestComment} letters.`)
  return { text: words, mentions: Array.isArray(mentions) ? mentions.filter((id): id is string => typeof id === 'string').slice(0, mostMentions) : [] }
}

function anchorFrom(value: unknown): Anchor {
  const { element, x, y, fallback } = (value ?? {}) as Partial<Record<keyof Anchor, unknown>>
  const place = (fallback ?? {}) as Record<string, unknown>
  const numbers = [x, y, place.x, place.y]
  const isElement = element === null || (typeof element === 'string' && element.length <= maximumName)
  if (!isElement || !numbers.every((number) => Number.isFinite(number))) throw new Problem(400, "That isn't a place for a comment.")
  return { element: element as string | null, x: x as number, y: y as number, fallback: { x: place.x as number, y: place.y as number } }
}

function contentFrom({ body }: FastifyRequest): Uint8Array {
  if (!Buffer.isBuffer(body)) throw new Problem(415, 'Send a Duranva drawing.')
  return body
}

/** Names travel in a header beside the drawing, never in the address, which ends up in logs. */
function headerOf(request: FastifyRequest, name: string): string {
  try {
    return decodeURIComponent(String(request.headers[name] ?? ''))
  } catch {
    throw new Problem(400, "That name can't be read.")
  }
}

/** Other websites can't use someone's browser to get in. The desktop app doesn't say where it's from. */
function isFromHere({ headers: { origin, host } }: IncomingMessage): boolean {
  return !origin || (URL.canParse(origin) && new URL(origin).host === host)
}

/** The server without a way to sign in, which the caller has to bring. */
export function createApp({ database, people, accepted, kept, website }: Options): FastifyInstance {
  const app = fastify({ bodyLimit: maximumUpload })
  const drawings = new Drawings(database, people, accepted)
  const comments = new Comments(database, drawings)
  const live = new Live(drawings, people, accepted, kept)

  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_request, body, done) => done(null, body))
  app.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
    if (error instanceof Problem) return reply.code(error.status).send({ message: error.message })
    if (error.statusCode === 413) return reply.code(413).send({ message: 'This drawing is too large to share.' })
    if (error.statusCode && error.statusCode < 500) return reply.code(error.statusCode).send({ message: "The server didn't understand that." })
    // Only the kind of error, because the rest can quote what someone sent.
    console.error(`Unexpected ${error.name}`, error.stack?.split('\n').filter((line) => line.trimStart().startsWith('at ')).join('\n'))
    return reply.code(500).send({ message: 'Something went wrong on the server.' })
  })
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ message: "This doesn't exist." }))

  void app.register(
    async (api) => {
      // Before anything else is read, for every address in here.
      api.addHook('onRequest', async (request) => {
        const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1]
        const person = token ? await people.identify(token) : null
        if (!person) throw new Problem(401, 'Sign in first.')
        await drawings.remember(person)
        request.person = person
      })
      api.addHook('onSend', async ({ method }, reply) => {
        reply.header('cache-control', 'no-store')
        // Whoever has a drawing open notices at once when it's renamed, deleted or no longer shared with them.
        if (method !== 'GET' && reply.statusCode < 300) await live.recheck()
      })
      api.addHook('preHandler', async (request) => {
        const { id, version, comment } = (request.params ?? {}) as { id?: string; version?: string; comment?: string }
        if ([id, version, comment].some((each) => each !== undefined && !uuid.test(each))) throw new Problem(404, "This doesn't exist, or it isn't shared with you.")
      })

      api.get('/me', async ({ person }) => ({ person, accepted }))
      api.post('/people/search', async (request) => {
        const { text } = fieldsOf(request)
        return typeof text === 'string' && text.trim() ? people.search(text.trim().slice(0, 100)) : []
      })

      api.get('/drawings', ({ person }) => drawings.list(person))
      api.post('/drawings', async (request, reply) => {
        const folder = folderFrom(request.headers['duranva-folder'])
        const info = await drawings.create(request.person, nameFrom(headerOf(request, 'duranva-name')), contentFrom(request), folder)
        return reply.code(201).send(info)
      })
      api.get<WithId>('/drawings/:id', ({ person, params }) => drawings.get(person, params.id))
      api.patch<WithId>('/drawings/:id', (request) => drawings.rename(request.person, request.params.id, nameFrom(fieldsOf(request).name)))
      api.delete<WithId>('/drawings/:id', async ({ person, params }, reply) => {
        await drawings.remove(person, params.id)
        return reply.code(204).send()
      })
      api.post<WithId>('/drawings/:id/restore', async ({ person, params }, reply) => {
        await drawings.restore(person, params.id)
        return reply.code(204).send()
      })
      api.post<WithId>('/drawings/:id/move', async (request, reply) => {
        await drawings.move(request.person, request.params.id, folderFrom(fieldsOf(request).folder))
        return reply.code(204).send()
      })
      api.get<WithId>('/drawings/:id/content', async ({ person, params }, reply) => {
        await live.save(params.id)
        return reply.type('application/octet-stream').send(Buffer.from(await drawings.download(person, params.id)))
      })
      api.get<WithId>('/drawings/:id/versions', ({ person, params }) => drawings.listVersions(person, params.id))
      api.post<WithId>('/drawings/:id/versions', async (request, reply) => {
        const { name, isAutomatic } = fieldsOf(request)
        // What people see now, which can be ahead of what's stored.
        await live.save(request.params.id)
        await drawings.saveVersion(request.person, request.params.id, nameFrom(name), isAutomatic === true)
        return reply.code(204).send()
      })
      api.get<WithVersion>('/drawings/:id/versions/:version', ({ person, params }) => drawings.readVersion(person, params.id, params.version))
      api.patch<WithVersion>('/drawings/:id/versions/:version', async (request, reply) => {
        await drawings.nameVersion(request.person, request.params.id, request.params.version, nameFrom(fieldsOf(request).name))
        return reply.code(204).send()
      })
      api.delete<WithVersion>('/drawings/:id/versions/:version', async ({ person, params }, reply) => {
        await drawings.removeVersion(person, params.id, params.version)
        await live.tidy(params.id)
        return reply.code(204).send()
      })
      api.get<WithPicture>('/drawings/:id/pictures/:picture', async ({ person, params }, reply) => {
        // Never as a picture, because an SVG that's opened by itself could run something.
        return reply.type('application/octet-stream').send(Buffer.from(await drawings.readPicture(person, params.id, params.picture)))
      })
      api.put<WithPicture>('/drawings/:id/pictures/:picture', async (request, reply) => {
        await drawings.addPicture(request.person, request.params.id, request.params.picture, contentFrom(request))
        return reply.code(204).send()
      })

      api.get<WithId>('/drawings/:id/people', ({ person, params }) => comments.people(person, params.id))
      api.get<WithId>('/drawings/:id/comments', ({ person, params }) => comments.list(person, params.id))
      api.post<WithId>('/drawings/:id/comments', async (request, reply) => {
        const { text, mentions } = wordsFrom(request)
        const added = await comments.add(request.person, request.params.id, text, mentions, anchorFrom(fieldsOf(request).anchor))
        await live.tellComments(request.params.id)
        return reply.code(201).send(added)
      })
      api.post<WithComment>('/drawings/:id/comments/:comment/replies', async (request, reply) => {
        const { text, mentions } = wordsFrom(request)
        await comments.reply(request.person, request.params.id, request.params.comment, text, mentions)
        await live.tellComments(request.params.id)
        return reply.code(204).send()
      })
      api.put<WithComment>('/drawings/:id/comments/:comment/resolved', async (request, reply) => {
        await comments.resolve(request.person, request.params.id, request.params.comment, fieldsOf(request).isResolved === true)
        await live.tellComments(request.params.id)
        return reply.code(204).send()
      })
      api.delete<WithComment>('/drawings/:id/comments/:comment', async ({ person, params }, reply) => {
        await comments.remove(person, params.id, params.comment)
        await live.tellComments(params.id)
        return reply.code(204).send()
      })
      api.post<WithId>('/drawings/:id/requests', async ({ person, params }, reply) => {
        await drawings.askToEdit(person, params.id)
        return reply.code(204).send()
      })
      api.put<WithMember>('/drawings/:id/requests/:person', async (request, reply) => {
        await drawings.answerRequest(request.person, request.params.id, request.params.person, fieldsOf(request).isAllowed === true)
        return reply.code(204).send()
      })
      api.get('/requests', ({ person }) => drawings.editRequests(person))
      api.get('/mentions', ({ person }) => comments.mentions(person))
      api.post('/mentions/seen', async (request, reply) => {
        const { thread } = fieldsOf(request)
        if (thread !== null && (typeof thread !== 'string' || !uuid.test(thread))) throw new Problem(400, "That isn't a comment.")
        await comments.see(request.person, thread)
        return reply.code(204).send()
      })

      api.get('/folders', ({ person }) => drawings.listFolders(person))
      api.post('/folders', async (request, reply) => reply.code(201).send(await drawings.createFolder(request.person, nameFrom(fieldsOf(request).name), folderFrom(fieldsOf(request).parent))))
      api.patch<WithId>('/folders/:id', async (request, reply) => {
        await drawings.renameFolder(request.person, request.params.id, nameFrom(fieldsOf(request).name))
        return reply.code(204).send()
      })
      api.delete<WithId>('/folders/:id', async ({ person, params }, reply) => {
        await drawings.removeFolder(person, params.id)
        return reply.code(204).send()
      })
      api.post<WithId>('/folders/:id/move', async (request, reply) => {
        await drawings.moveFolder(request.person, request.params.id, folderFrom(fieldsOf(request).parent))
        return reply.code(204).send()
      })
      api.put('/order', async (request, reply) => {
        const { items } = fieldsOf(request)
        if (!Array.isArray(items) || items.length > mostArranged || !items.every((id) => typeof id === 'string' && uuid.test(id))) throw new Problem(400, "That isn't an order.")
        await drawings.arrange(request.person, [...new Set(items as string[])])
        return reply.code(204).send()
      })

      for (const kind of ['drawing', 'folder'] as const) {
        api.get<WithId>(`/${kind}s/:id/members`, ({ person, params }) => drawings.members(person, kind, params.id))
        api.put<WithMember>(`/${kind}s/:id/members/:person`, async (request, reply) => {
          const { role } = fieldsOf(request)
          if (!isRole(role)) throw new Problem(400, 'Choose viewer, editor or owner.')
          await drawings.share(request.person, kind, request.params.id, request.params.person, role)
          return reply.code(204).send()
        })
        api.delete<WithMember>(`/${kind}s/:id/members/:person`, async ({ person, params }, reply) => {
          await drawings.unshare(person, kind, params.id, params.person)
          return reply.code(204).send()
        })
      }
    },
    { prefix: '/api' }
  )

  if (website) addWebsite(app, website)
  app.server.on('upgrade', (request, socket, head) => {
    if (request.url === '/api/live' && isFromHere(request)) live.upgrade(request, socket, head)
    else socket.destroy()
  })
  // Before the server waits for its connections to end.
  app.addHook('preClose', () => live.close())
  const clear = async () => {
    await drawings.clearDeleted()
    for (const id of await drawings.clearVersions()) await live.tidy(id)
  }
  app.addHook('onReady', clear)
  const daily = setInterval(() => void clear().catch(() => console.error("Old drawings and versions couldn't be cleared.")), 24 * 60 * 60 * 1000)
  daily.unref()
  app.addHook('onClose', async () => clearInterval(daily))
  return app
}
