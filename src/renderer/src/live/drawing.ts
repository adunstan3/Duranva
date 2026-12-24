import type { Answer, DrawingInfo } from '../../../shared/sharing'
import { getAsset, registerAsset } from '../document/assets'
import type { History } from '../editor/history'
import type { Scene } from '../scene/model'
import { completePatch } from '../text/layout'
import { applyChange, changeBetween, isEqual, isNothing, noChange, own, picturesIn, picturesOf, sceneOfDocument, undoChange, type Change, type LiveDocument } from './change'
import type { Patches } from '../editor/transform'
import { noMoves } from './moving'
import { liveVersion, type FromServer, type Participant, type Presence, type ToServer } from './messages'

/** What this needs from the outside. The sign-in isn't part of it. */
export interface Link {
  /** Starts a connection. Everything about it arrives with this key, until it's `closed`. */
  connect(key: string, opening: Omit<Extract<ToServer, { type: 'open' }>, 'token'>): void
  send(key: string, message: ToServer): void
  disconnect(key: string): void
  readPicture(drawing: string, id: string): Promise<Answer<Uint8Array>>
  addPicture(drawing: string, id: string, content: Uint8Array): Promise<Answer<null>>
}

export interface Listener {
  /** Someone else's change, or what became of one's own. */
  onScene(scene: Scene): void
  onInfo(info: DrawingInfo): void
  /** Whether everything is stored, and whether the server can be reached. */
  onStatus(): void
  /** There may be new ones. */
  onComments(): void
  onRefused(message: string): void
  onEnded(message: string): void
}

interface Sent {
  readonly number: number
  readonly change: Change
  isSent: boolean
}

interface Step {
  readonly change: Change
  readonly before: LiveDocument
}

const retryDelays = [500, 1000, 2000, 5000]
const presenceDelay = 50

/**
 * A drawing on the server, as one person works on it. Their changes show at once and are made again on
 * top of those of others as these come in, until the server has put them all in one order.
 */
export class LiveDrawing implements History {
  /** What the server has, as far as is known here. */
  private base!: LiveDocument
  /** The same, with this person's own changes that aren't in there yet. */
  private now!: LiveDocument
  private shown!: Scene
  private pending: Sent[] = []
  /** Changes that the server has but hasn't stored. If it stops, they have to be sent again. */
  private unstored: { readonly revision: number; readonly change: Change }[] = []
  private undoStack: Step[][] = []
  private redoStack: Step[][] = []

  private readonly client = crypto.randomUUID()
  private key = ''
  private instance = ''
  private revision = 0
  private number = 0
  private isConnected = false
  private isClosed = false
  private failures = 0
  private retry: ReturnType<typeof setTimeout> | undefined
  private inbox: Promise<void> = Promise.resolve()
  private isSending = false
  /** The pictures that are known to be on the server. */
  private pictures = new Set<string>()

  private opened: ((problem: string | null) => void) | null = null
  private people: readonly Participant[] = []
  private readonly peopleListeners = new Set<() => void>()
  private presence: Presence = { cursor: null, selection: [], moving: noMoves }
  private moving: Patches = noMoves
  private presenceTimer: ReturnType<typeof setTimeout> | undefined

  info!: DrawingInfo
  accepted: readonly string[] = []
  /** Why the server can't be reached, if so. */
  problem: string | null = null

  constructor(
    private readonly id: string,
    private readonly link: Link,
    private readonly listener: Listener
  ) {}

  get scene(): Scene {
    return this.shown
  }

  /** Whether the server has stored everything. */
  get isStored(): boolean {
    return this.pending.length === 0 && this.unstored.length === 0
  }

  /** Whether some of it never reached the server. */
  get hasUnsent(): boolean {
    return this.pending.length > 0
  }

  get isOffline(): boolean {
    return !this.isConnected
  }

  /** Whether it has already been tried again without success. */
  get isGivingTrouble(): boolean {
    return !this.isConnected && this.failures > 1
  }

  // Connection

  /** Returns why it couldn't be opened, or null if it could. */
  open(): Promise<string | null> {
    return new Promise((resolve) => {
      this.opened = resolve
      this.connect()
    })
  }

  private connect(): void {
    this.key = crypto.randomUUID()
    this.link.connect(this.key, { type: 'open', drawing: this.id, client: this.client, version: liveVersion })
  }

  /** Tries again at once, instead of waiting for the next time. */
  retryNow(): void {
    if (this.isConnected || this.isClosed || this.key) return
    clearTimeout(this.retry)
    this.connect()
  }

  close(): void {
    this.isClosed = true
    clearTimeout(this.retry)
    clearTimeout(this.presenceTimer)
    this.link.disconnect(this.key)
  }

  /** Waits until the server has stored everything. Returns whether that happened in time. */
  settle(patience: number): Promise<boolean> {
    if (this.isStored) return Promise.resolve(true)
    if (this.isGivingTrouble) return Promise.resolve(false)
    return new Promise((resolve) => {
      const end = Date.now() + patience
      const look = () => {
        if (this.isStored) resolve(true)
        else if (this.isClosed || this.isGivingTrouble || Date.now() > end) resolve(false)
        else setTimeout(look, 20)
      }
      look()
    })
  }

  /** Takes in what came from the server, one thing after another. */
  receive(key: string, message: FromServer | { readonly type: 'closed' }): void {
    if (key !== this.key || this.isClosed) return
    if (message.type === 'closed') {
      this.key = ''
      return this.lost("The server can't be reached.")
    }
    if (message.type === 'ended') {
      this.key = ''
      if (message.reason === 'signed-out' && !this.opened) return this.lost('Sign in again to go on working together.')
      if (this.opened) return this.fail(message.message)
      if (message.reason === 'failed') return this.lost(message.message)
      this.isConnected = false
      this.isClosed = true
      return this.listener.onEnded(message.message)
    }
    // Pictures come first, so that nothing is shown without them.
    this.inbox = this.inbox.then(async () => {
      if (message.type === 'ready') await this.fetchPictures(picturesOf(message.document))
      if (message.type === 'changed' && message.number === undefined) await this.fetchPictures(picturesIn(message.change))
      if (key === this.key && !this.isClosed) this.handle(message)
    })
  }

  private fail(problem: string): void {
    this.isClosed = true
    this.opened?.(problem)
    this.opened = null
  }

  private lost(problem: string): void {
    if (this.opened) return this.fail(problem)
    this.isConnected = false
    this.problem = problem
    for (const sent of this.pending) sent.isSent = false
    this.setPeople([])
    this.retry = setTimeout(() => this.connect(), retryDelays[Math.min(this.failures, retryDelays.length - 1)])
    this.failures++
    this.listener.onStatus()
  }

  private handle(message: Exclude<FromServer, { type: 'ended' }>): void {
    switch (message.type) {
      case 'ready':
        return this.start(message)
      case 'changed':
        return this.take(message)
      case 'refused':
        this.pending = this.pending.filter(({ number }) => number !== message.number)
        this.rebase()
        this.listener.onRefused(message.message)
        return this.listener.onStatus()
      case 'saved':
        this.unstored = this.unstored.filter(({ revision }) => revision > message.revision)
        return this.listener.onStatus()
      case 'info':
        this.info = message.info
        return this.listener.onInfo(message.info)
      case 'comments':
        return this.listener.onComments()
      case 'joined':
        return this.setPeople([...this.people, message.participant])
      case 'left':
        return this.setPeople(this.people.filter(({ session }) => session !== message.session))
      case 'presence': {
        const { cursor, selection, moving } = message
        return this.setPeople(this.people.map((each) => (each.session === message.session ? { ...each, cursor, selection, moving } : each)))
      }
      case 'alive':
        return
    }
  }

  private start(message: Extract<FromServer, { type: 'ready' }>): void {
    const { info, accepted, document, revision, instance, last, people } = message
    // A server that started again can have lost what it hadn't stored. Making a change twice does no harm.
    if (instance !== this.instance) {
      const again = this.unstored.map(({ change }) => ({ number: 0, change, isSent: false }))
      this.unstored = []
      this.pending = [...again, ...this.pending].map(({ change }, i) => ({ number: last + i + 1, change, isSent: false }))
      this.number = last + this.pending.length
    } else {
      const arrived = this.pending.filter(({ number }) => number <= last)
      this.unstored.push(...arrived.map(({ change }) => ({ revision, change })))
      this.pending = this.pending.filter(({ number }) => number > last)
    }
    Object.assign(this, { info, accepted, revision, instance, base: document, isConnected: true, failures: 0, problem: null })
    this.pictures = new Set(picturesOf(document))
    this.setPeople(people)
    if (this.opened) {
      this.now = document
      this.shown = sceneOfDocument(document)
      this.opened(null)
      this.opened = null
    } else {
      this.rebase()
      this.listener.onInfo(info)
      this.listener.onComments()
    }
    this.sendPresence()
    void this.sendPending()
    this.listener.onStatus()
  }

  // Changes

  private take({ revision, change, number, isAsSent }: Extract<FromServer, { type: 'changed' }>): void {
    this.revision = revision
    this.base = applyChange(this.base, change)
    for (const picture of picturesIn(change)) this.pictures.add(picture)
    if (number !== undefined) {
      const mine = this.pending.find((sent) => sent.number === number)
      this.pending = this.pending.filter((sent) => sent.number > number)
      if (mine) this.unstored.push({ revision, change: mine.change })
      this.listener.onStatus()
      // It's as it was shown already.
      if (isAsSent) return
    }
    this.rebase()
    if (number !== undefined) this.fitCombinedText(change)
  }

  /** Makes one's own changes again on top of what the server has. */
  private rebase(): void {
    this.now = this.pending.reduce((document, { change }) => applyChange(document, change), this.base)
    this.shown = sceneOfDocument(this.now, this.shown)
    this.listener.onScene(this.shown)
  }

  /** Words that were combined with someone else's can need more room. */
  private fitCombinedText(change: Change): void {
    const updated = Object.fromEntries(
      Object.entries(change.updated).flatMap(([id, { text }]) => {
        const element = text === undefined ? undefined : own(this.shown.elements, id)
        if (!element) return []
        const patch = Object.entries(completePatch(element, {})).filter(([key, value]) => !isEqual(element[key as keyof typeof element], value))
        return patch.length > 0 ? [[id, Object.fromEntries(patch)]] : []
      })
    )
    if (Object.keys(updated).length === 0) return
    this.make({ ...noChange, updated })
    this.shown = sceneOfDocument(this.now, this.shown)
    this.listener.onScene(this.shown)
  }

  /** Makes a change here and sends it. Returns how to take it back. */
  private make(change: Change): Step {
    const step = { change, before: this.now }
    this.now = applyChange(this.now, change)
    this.pending.push({ number: ++this.number, change, isSent: false })
    void this.sendPending()
    this.listener.onStatus()
    return step
  }

  private async sendPending(): Promise<void> {
    if (this.isSending) return
    this.isSending = true
    for (;;) {
      const next = this.pending.find(({ isSent }) => !isSent)
      if (!next || !this.isConnected || this.isClosed) break
      const { key } = this
      const problem = await this.sendPictures(next.change)
      // Everything is sent again after a new connection.
      if (key !== this.key || !this.pending.includes(next)) continue
      if (problem?.status === 0) break
      if (problem) {
        this.handle({ type: 'refused', number: next.number, message: problem.message })
        continue
      }
      next.isSent = true
      this.link.send(this.key, { type: 'change', number: next.number, seen: this.revision, change: next.change })
    }
    this.isSending = false
  }

  // Pictures

  private async sendPictures(change: Change): Promise<Extract<Answer<null>, { ok: false }> | null> {
    for (const id of picturesIn(change)) {
      const asset = this.pictures.has(id) ? undefined : getAsset(id)
      if (!asset) continue
      const answer = await this.link.addPicture(this.id, id, asset.bytes)
      if (!answer.ok) return answer
      this.pictures.add(id)
    }
    return null
  }

  /** How an earlier version of this drawing looks. */
  async sceneOf(document: LiveDocument): Promise<Scene> {
    await this.fetchPictures(picturesOf(document))
    return sceneOfDocument(document)
  }

  private async fetchPictures(ids: readonly string[]): Promise<void> {
    await Promise.all(
      ids.filter((id) => !getAsset(id)).map(async (id) => {
        const answer = await this.link.readPicture(this.id, id)
        if (answer.ok) registerAsset(id, answer.value)
      })
    )
  }

  // History

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  record(before: Scene, after: Scene): void {
    this.add(before, after, false)
  }

  amend(before: Scene, after: Scene): void {
    this.add(before, after, true)
  }

  private add(before: Scene, after: Scene, isMore: boolean): void {
    const change = changeBetween(before, after, this.now.positions)
    this.shown = after
    if (isNothing(change)) return
    const latest = isMore ? (this.undoStack.pop() ?? []) : []
    this.undoStack.push([...latest, this.make(change)])
    this.redoStack = []
  }

  undo(): Scene | null {
    return this.goBack(this.undoStack, this.redoStack)
  }

  redo(): Scene | null {
    return this.goBack(this.redoStack, this.undoStack)
  }

  /** Skips steps that others have since replaced completely, because undoing those would seem to do nothing. */
  private goBack(from: Step[][], to: Step[][]): Scene | null {
    for (;;) {
      const steps = from.pop()
      if (!steps) return null
      const back = steps.toReversed().flatMap(({ change, before }) => {
        const undone = undoChange(change, before, this.now)
        return isNothing(undone) ? [] : [this.make(undone)]
      })
      if (back.length === 0) continue
      to.push(back)
      this.shown = sceneOfDocument(this.now, this.shown)
      return this.shown
    }
  }

  // People

  readonly getPeople = (): readonly Participant[] => this.people

  /** What the others are dragging. The same object until something moves. */
  readonly getMoving = (): Patches => this.moving

  readonly subscribePeople = (listener: () => void): (() => void) => {
    this.peopleListeners.add(listener)
    return () => this.peopleListeners.delete(listener)
  }

  private setPeople(people: readonly Participant[]): void {
    this.people = people
    const moving: Patches = Object.assign({}, ...people.map((each) => each.moving))
    if (!isEqual(moving, this.moving)) this.moving = moving
    for (const listener of this.peopleListeners) listener()
  }

  /** Lets the others see where this person is. */
  show(presence: Partial<Presence>): void {
    const next = { ...this.presence, ...presence }
    if (isEqual(next, this.presence)) return
    this.presence = next
    this.presenceTimer ??= setTimeout(() => this.sendPresence(), presenceDelay)
  }

  private sendPresence(): void {
    clearTimeout(this.presenceTimer)
    this.presenceTimer = undefined
    if (this.isConnected) this.link.send(this.key, { type: 'presence', ...this.presence })
  }
}
