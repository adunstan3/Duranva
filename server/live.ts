import { randomUUID } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import { WebSocketServer, type WebSocket } from 'ws'
import { boundsOf } from '../src/renderer/src/scene/geometry'
import { applyChange, isEqual, isNothing, own, type Change, type LiveDocument } from '../src/renderer/src/live/change'
import { checkMoves, noMoves } from '../src/renderer/src/live/moving'
import { checkChange, withRepairs } from '../src/renderer/src/live/check'
import { liveVersion, type FromServer, type Participant, type Presence, type ToServer } from '../src/renderer/src/live/messages'
import type { DrawingInfo } from '../src/shared/sharing'
import { acceptedIn, checkMarkings } from './classification'
import type { Drawings, Gone, Snapshot, Stored } from './drawings'
import type { People, Person } from './people'
import { Problem } from './problem'

const largestMessage = 32 * 1024 * 1024
/** Someone who can't keep up is cut off, and gets everything again when they reconnect. */
const mostWaiting = 128 * 1024 * 1024
const timeToOpen = 10_000
const saveDelay = 500
const heartbeat = 10_000
const mostSelected = 1000
/** While people keep working, how it was is kept this often. After a break, it's kept before the first change. */
const versionInterval = 30 * 60_000

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

class Connection {
  info: DrawingInfo | null = null
  isAlive = true
  hasChanged = false
  presence: Presence = { cursor: null, selection: [], moving: noMoves }

  constructor(
    readonly session: number,
    readonly person: Person,
    readonly client: string,
    private readonly colour: number,
    private readonly socket: WebSocket
  ) {}

  get participant(): Participant {
    return { session: this.session, person: this.person.id, name: this.person.name, colour: this.colour, ...this.presence }
  }

  send(message: FromServer | string): void {
    if (this.socket.bufferedAmount > mostWaiting) return this.socket.terminate()
    this.socket.send(typeof message === 'string' ? message : JSON.stringify(message))
  }

  ping(): void {
    if (!this.isAlive) return this.socket.terminate()
    this.isAlive = false
    this.socket.ping()
    this.send({ type: 'alive' })
  }

  end(reason: Extract<FromServer, { type: 'ended' }>['reason'], message: string): void {
    this.send({ type: 'ended', reason, message })
    this.socket.close()
  }

  cut(): void {
    this.socket.terminate()
  }
}

/** One drawing that people have open. Changes are made here one after another, in the order they arrive. */
class Room {
  readonly instance = randomUUID()
  isClosed = false
  readonly connections = new Set<Connection>()
  /** The number of the last change from each client, so that one that's sent again isn't made twice. */
  private readonly last = new Map<string, number>()
  private savedRevision: number
  private changedBy: string
  private changedAt: Date
  private document: LiveDocument
  private revision: number
  /** The last version that was kept. */
  private latest: { readonly time: Date; readonly revision: number } | null
  /** Versions that are stored with the next save. */
  private versions: readonly Snapshot[] = []
  /** Elements that were removed since the last save. */
  private gone: readonly Gone[] = []
  private timer: ReturnType<typeof setTimeout> | undefined
  private saving: Promise<void> = Promise.resolve()

  constructor(
    readonly id: string,
    private readonly drawings: Drawings,
    private readonly accepted: readonly string[],
    { document, revision, time, person, latest }: Stored
  ) {
    this.document = document
    this.revision = revision
    this.savedRevision = revision
    this.changedAt = time
    this.changedBy = person
    this.latest = latest
  }

  private broadcast(message: FromServer, except?: Connection): void {
    const text = JSON.stringify(message)
    for (const connection of this.connections) if (connection !== except) connection.send(text)
  }

  join(connection: Connection, info: DrawingInfo): void {
    connection.info = info
    connection.send({
      type: 'ready',
      info,
      accepted: this.accepted,
      document: this.document,
      revision: this.revision,
      instance: this.instance,
      last: this.last.get(connection.client) ?? 0,
      session: connection.session,
      people: [...this.connections].map(({ participant }) => participant)
    })
    if (this.savedRevision === this.revision) connection.send({ type: 'saved', revision: this.revision })
    this.connections.add(connection)
    this.broadcast({ type: 'joined', participant: connection.participant }, connection)
  }

  leave(connection: Connection): void {
    if (this.connections.delete(connection)) this.broadcast({ type: 'left', session: connection.session })
  }

  show(connection: Connection, { cursor, selection, moving }: { cursor?: unknown; selection?: unknown; moving?: unknown }): void {
    const { x, y } = (cursor ?? {}) as Record<string, unknown>
    connection.presence = {
      cursor: Number.isFinite(x) && Number.isFinite(y) ? { x: x as number, y: y as number } : null,
      selection: Array.isArray(selection) ? selection.filter((id): id is string => typeof id === 'string').slice(0, mostSelected) : [],
      moving: connection.info?.role === 'viewer' ? noMoves : checkMoves(this.document.elements, moving)
    }
    this.broadcast({ type: 'presence', session: connection.session, ...connection.presence }, connection)
  }

  change(connection: Connection, message: { number?: unknown; seen?: unknown; change?: unknown }): void {
    const { number, seen } = message
    if (!Number.isSafeInteger(number) || !Number.isSafeInteger(seen)) throw new Problem(400, "The server didn't understand that.")
    const sent = number as number
    if (sent <= (this.last.get(connection.client) ?? 0)) return
    this.last.set(connection.client, sent)
    if (connection.info?.role === 'viewer') return connection.send({ type: 'refused', number: sent, message: 'You can only look at this drawing.' })
    const checked = checkChange(this.document, message.change)
    try {
      this.checkMarkings(checked)
    } catch (error) {
      if (!(error instanceof Problem)) throw error
      void this.log(connection, 'refused')
      return connection.send({ type: 'refused', number: sent, message: error.message })
    }
    const change = withRepairs(this.document, checked, this.accepted, (seen as number) < this.revision)
    if (!isNothing(change)) {
      this.keepVersion()
      const { elements } = this.document
      this.gone = [...this.gone, ...change.removed.flatMap((id) => (own(elements, id) ? [{ element: id, ...boundsOf(elements[id]!) }] : []))]
      this.document = applyChange(this.document, change)
      this.revision++
      this.changedBy = connection.person.id
      this.changedAt = new Date()
      this.saveSoon()
      if (!connection.hasChanged) void this.log(connection, 'change')
      connection.hasChanged = true
      this.broadcast({ type: 'changed', revision: this.revision, change }, connection)
    }
    // Its words were combined with those of others, or something was left out or repaired.
    const isAsSent = isEqual({ ...change, texts: {} }, { ...(message.change as Change), texts: {} })
    connection.send({ type: 'changed', revision: this.revision, change, number: sent, isAsSent })
    if (this.savedRevision === this.revision) connection.send({ type: 'saved', revision: this.revision })
  }

  /** Called before a change. */
  private keepVersion(): void {
    const { document, revision, latest } = this
    const isDue = !latest || (latest.revision !== revision && Date.now() - latest.time.getTime() >= versionInterval)
    if (!isDue || Object.keys(document.elements).length === 0) return
    this.latest = { time: new Date(), revision }
    this.versions = [...this.versions, { document, revision, time: this.changedAt, person: this.changedBy }]
  }

  /** Only what the change brings in, because the rest was checked before. */
  private checkMarkings({ added, updated, marking }: Change): void {
    const elements = [...added, ...Object.entries(updated).flatMap(([id, patch]) => (patch.marking ? [{ ...this.document.elements[id]!, ...patch }] : []))]
    const settings = { ...this.document.settings, ...(marking === undefined ? {} : { marking }) }
    const parts = { elements: Object.fromEntries(elements.map((element) => [element.id, element])), order: [], settings }
    checkMarkings(parts, this.accepted)
  }

  private async log(connection: Connection, action: 'change' | 'refused'): Promise<void> {
    await this.drawings.logLive(connection.person, this.id, action).catch(() => console.error("Activity couldn't be recorded."))
  }

  /** Tells everyone what they may do now, after sharing has changed. */
  async recheck(): Promise<void> {
    await Promise.all(
      [...this.connections].map(async (connection) => {
        const info = await this.drawings.look(connection.person, this.id)
        if (!info) {
          this.leave(connection)
          connection.end('gone', "This drawing was deleted, or it's no longer shared with you.")
        } else {
          const { name, role, folder } = connection.info!
          connection.info = info
          if (info.name !== name || info.role !== role || info.folder !== folder) connection.send({ type: 'info', info })
        }
      })
    )
  }

  private saveSoon(): void {
    if (this.isClosed) return
    this.timer ??= setTimeout(() => void this.save().catch(() => {}), saveDelay)
  }

  /** Stores everything up to now. */
  save(): Promise<void> {
    clearTimeout(this.timer)
    this.timer = undefined
    const saved = this.saving.then(async () => {
      const { document, revision, versions, gone } = this
      if (revision === this.savedRevision) return
      await this.drawings.saveLive(this.id, { document, revision, person: this.changedBy }, versions, gone)
      this.gone = this.gone.filter((each) => !gone.includes(each))
      this.versions = this.versions.filter((version) => !versions.includes(version))
      this.savedRevision = revision
      this.broadcast({ type: 'saved', revision })
      if (gone.length > 0) this.tellComments()
    })
    this.saving = saved.catch(() => {
      console.error("A drawing couldn't be stored. Trying again.")
      this.saveSoon()
    })
    return saved
  }

  /** Everyone asks for the comments again. */
  tellComments(): void {
    this.broadcast({ type: 'comments' })
  }

  tidy(): Promise<void> {
    return this.drawings.tidyPictures(this.id, this.document)
  }
}

/** Lets people work on the same drawing at the same time. */
export class Live {
  private readonly rooms = new Map<string, Promise<Room>>()
  private readonly sockets = new WebSocketServer({ noServer: true, maxPayload: largestMessage })
  private readonly timer = setInterval(() => void this.eachConnection((connection) => connection.ping()), heartbeat)
  private sessions = 0

  constructor(
    private readonly drawings: Drawings,
    private readonly people: People,
    private readonly accepted: readonly string[],
    private readonly kept: readonly string[] = []
  ) {
    this.timer.unref()
  }

  private async eachConnection(act: (connection: Connection) => void): Promise<void> {
    for (const room of await Promise.all(this.rooms.values())) for (const connection of room.connections) act(connection)
  }

  upgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    this.sockets.handleUpgrade(request, socket, head, (opened) => this.accept(opened))
  }

  private accept(socket: WebSocket): void {
    let joined: { connection: Connection; room: Room } | null = null
    let isClosed = false
    let queue: Promise<void> = Promise.resolve()
    const tooSlow = setTimeout(() => socket.terminate(), timeToOpen)
    const refuse = (reason: Extract<FromServer, { type: 'ended' }>['reason'], message: string) => {
      if (isClosed) return
      socket.send(JSON.stringify({ type: 'ended', reason, message } satisfies FromServer))
      socket.close()
    }

    const open = async (message: Partial<Extract<ToServer, { type: 'open' }>>) => {
      clearTimeout(tooSlow)
      const { token, drawing, client, version } = message
      if (message.type !== 'open' || typeof token !== 'string' || typeof client !== 'string' || !uuid.test(client)) return refuse('failed', "The server didn't understand that.")
      if (version !== liveVersion) return refuse('outdated', 'Update Duranva to work on shared drawings.')
      const person = await this.people.identify(token)
      if (!person) return refuse('signed-out', 'Sign in again.')
      const gone = "This drawing was deleted, or it isn't shared with you."
      if (typeof drawing !== 'string' || !uuid.test(drawing) || !(await this.drawings.look(person, drawing))) return refuse('gone', gone)
      const room = await this.room(drawing)
      const connection = new Connection(++this.sessions, person, client, await this.drawings.colourOf(person, drawing), socket)
      // Asked again now that nothing else has to be waited for, in case it has just changed.
      const info = await this.drawings.look(person, drawing)
      if (!info) return refuse('gone', gone)
      if (isClosed) return void this.leaveIfEmpty(room)
      room.join(connection, info)
      joined = { connection, room }
      socket.on('pong', () => (connection.isAlive = true))
      await this.drawings.logLive(person, drawing, 'read')
    }

    const handle = async (data: string) => {
      const message = JSON.parse(data) as Partial<ToServer>
      if (typeof message !== 'object' || message === null) throw new Problem(400, "The server didn't understand that.")
      if (!joined) return open(message as Partial<Extract<ToServer, { type: 'open' }>>)
      const { connection, room } = joined
      // Someone who has just lost access can still have sent something.
      if (!room.connections.has(connection)) return
      if (message.type === 'change') room.change(connection, message)
      if (message.type === 'presence') room.show(connection, message)
    }

    socket.on('message', (data) => {
      queue = queue.then(() => handle(String(data))).catch((error: unknown) => {
        // Only the kind of error, because the rest can quote what someone sent.
        if (!(error instanceof Problem)) console.error(`Unexpected ${error instanceof Error ? error.name : 'problem'} in a live drawing`)
        refuse('failed', 'Something went wrong on the server.')
      })
    })
    // It also closes, which is handled below.
    socket.on('error', () => {})
    socket.on('close', () => {
      isClosed = true
      clearTimeout(tooSlow)
      queue = queue.then(async () => {
        if (!joined) return
        joined.room.leave(joined.connection)
        await this.leaveIfEmpty(joined.room)
      }).catch(() => console.error("A drawing couldn't be closed."))
    })
  }

  private async room(id: string): Promise<Room> {
    for (;;) {
      let opening = this.rooms.get(id)
      if (!opening) {
        opening = this.drawings.loadLive(id).then((stored) => new Room(id, this.drawings, acceptedIn(stored.document, this.accepted, this.kept), stored))
        this.rooms.set(id, opening)
        opening.catch(() => this.rooms.delete(id))
      }
      const room = await opening
      // The last person can have left in the meantime.
      if (this.rooms.get(id) === opening) return room
    }
  }

  private async leaveIfEmpty(room: Room): Promise<void> {
    if (room.connections.size > 0) return
    await room.save()
    if (room.connections.size > 0 || room.isClosed) return
    room.isClosed = true
    this.rooms.delete(room.id)
    await room.tidy()
  }

  /** Stores the latest changes to a drawing, before it's read in another way. */
  async save(id: string): Promise<void> {
    await (await this.rooms.get(id))?.save()
  }

  /** After someone has said something. */
  async tellComments(id: string): Promise<void> {
    ;(await this.rooms.get(id))?.tellComments()
  }

  /** Removes the pictures that nothing needs any more, now or once everyone has left. */
  async tidy(id: string): Promise<void> {
    await this.leaveIfEmpty(await this.room(id))
  }

  /** After who may do what has changed. */
  async recheck(): Promise<void> {
    await Promise.all([...this.rooms.values()].map(async (room) => (await room).recheck()))
  }

  async close(): Promise<void> {
    clearInterval(this.timer)
    const rooms = await Promise.all(this.rooms.values())
    // Apps keep what couldn't be stored, and send it again.
    await Promise.allSettled(rooms.map((room) => room.save()))
    for (const room of rooms) room.isClosed = true
    await this.eachConnection((connection) => connection.cut())
    this.rooms.clear()
    this.sockets.close()
  }
}
