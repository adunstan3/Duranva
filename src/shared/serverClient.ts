import type { LiveDocument } from '../renderer/src/live/change'
import type { Anchor, Answer, DrawingInfo, EditRequest, FolderInfo, Member, Mention, Person, Role, ServerApi, ServerStatus, SharedKind, Thread, VersionInfo } from './sharing'

const longestWait = 30_000
const longestSilence = 25_000

type Fetch = (url: string, init: RequestInit) => Promise<Response>

interface Request {
  readonly body?: object
  readonly file?: Uint8Array
  readonly headers?: Record<string, string>
}

/** Where the sign-in is kept. */
export interface SignInStore {
  read(): string | null
  write(token: string | null): void
}

function memory(): SignInStore {
  let token: string | null = null
  return { read: () => token, write: (next) => void (token = next) }
}

/** Talks to the server. The desktop app uses this outside the page, so that the page never holds the sign-in. */
export class ServerClient implements ServerApi {
  private readonly sockets = new Map<string, WebSocket>()

  constructor(
    private readonly address: string | null,
    private readonly fetch: Fetch,
    /** Hears what arrives on a connection, and when it's closed. */
    private readonly onLive: (key: string, message: object) => void,
    private readonly signInStore: SignInStore = memory()
  ) {}

  private get token(): string | null {
    return this.signInStore.read()
  }

  private set token(token: string | null) {
    this.signInStore.write(token)
  }

  private async request(method: string, path: string, { body, file, headers }: Request = {}): Promise<Answer<Response>> {
    if (!this.address) return { ok: false, status: 0, message: "This copy of Duranva isn't connected to a server." }
    try {
      const type: Record<string, string> = file ? { 'content-type': 'application/octet-stream' } : body ? { 'content-type': 'application/json' } : {}
      const response = await this.fetch(this.address + path, {
        method,
        headers: { ...type, ...headers, ...(this.token ? { authorization: `Bearer ${this.token}` } : {}) },
        ...(file ? { body: new Uint8Array(file) } : body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(longestWait)
      })
      if (response.ok) return { ok: true, value: response }
      const problem = (await response.json().catch(() => null)) as { message?: unknown } | null
      return { ok: false, status: response.status, message: typeof problem?.message === 'string' ? problem.message : 'Something went wrong on the server.' }
    } catch {
      return { ok: false, status: 0, message: "The server can't be reached." }
    }
  }

  private async ask<T>(method: string, path: string, request?: Request): Promise<Answer<T>> {
    const answer = await this.request(method, path, request)
    if (!answer.ok) return answer
    try {
      return { ok: true, value: (answer.value.status === 204 ? null : await answer.value.json()) as T }
    } catch {
      return { ok: false, status: 0, message: 'The connection to the server was lost.' }
    }
  }

  async getStatus(): Promise<ServerStatus> {
    if (!this.address) return { status: 'none' }
    if (this.token) {
      const me = await this.ask<{ person: Person; accepted: string[] }>('GET', '/api/me')
      if (me.ok) return { status: 'signed-in', ...me.value }
      if (me.status !== 401) return { status: 'unreachable' }
      this.token = null
    }
    const people = await this.ask<Person[]>('GET', '/local/people')
    return people.ok ? { status: 'signed-out', people: people.value } : { status: 'unreachable' }
  }

  async signIn(id: string): Promise<Answer<null>> {
    const answer = await this.ask<{ token: string }>('POST', '/local/sign-in', { body: { id } })
    if (!answer.ok) return answer
    this.token = answer.value.token
    return { ok: true, value: null }
  }

  async signOut(): Promise<void> {
    this.token = null
    for (const key of [...this.sockets.keys()]) await this.disconnect(key)
  }

  searchPeople(text: string) {
    return this.ask<Person[]>('POST', '/api/people/search', { body: { text } })
  }

  listDrawings() {
    return this.ask<DrawingInfo[]>('GET', '/api/drawings')
  }

  createDrawing(name: string, file: Uint8Array, folder: string | null) {
    return this.ask<DrawingInfo>('POST', '/api/drawings', { file, headers: { 'duranva-name': encodeURIComponent(name), ...(folder ? { 'duranva-folder': folder } : {}) } })
  }

  async connect(key: string, opening: object): Promise<void> {
    const { address, token } = this
    if (!address) return this.onLive(key, { type: 'closed' })
    const socket = new WebSocket(`${address.replace(/^http/, 'ws')}/api/live`)
    let silence: ReturnType<typeof setTimeout> | undefined
    const close = () => {
      clearTimeout(silence)
      if (!this.sockets.delete(key)) return
      socket.close()
      this.onLive(key, { type: 'closed' })
    }
    // The server says something every few seconds. A connection can be gone without anyone noticing.
    const listen = () => {
      clearTimeout(silence)
      silence = setTimeout(close, longestSilence)
    }
    this.sockets.set(key, socket)
    listen()
    socket.addEventListener('open', () => socket.send(JSON.stringify({ ...opening, token: token ?? '' })))
    socket.addEventListener('message', ({ data }) => {
      listen()
      if (this.sockets.has(key)) this.onLive(key, JSON.parse(String(data)) as object)
    })
    socket.addEventListener('close', close)
    socket.addEventListener('error', close)
  }

  async send(key: string, message: object): Promise<void> {
    const socket = this.sockets.get(key)
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }

  async disconnect(key: string): Promise<void> {
    const socket = this.sockets.get(key)
    this.sockets.delete(key)
    socket?.close()
  }

  readPicture(id: string, picture: string) {
    return this.readFile(`${drawing(id)}/pictures/${encodeURIComponent(picture)}`)
  }

  downloadDrawing(id: string) {
    return this.readFile(`${drawing(id)}/content`)
  }

  private async readFile(path: string): Promise<Answer<Uint8Array>> {
    const answer = await this.request('GET', path)
    if (!answer.ok) return answer
    try {
      return { ok: true, value: new Uint8Array(await answer.value.arrayBuffer()) }
    } catch {
      return { ok: false, status: 0, message: 'The connection to the server was lost.' }
    }
  }

  addPicture(id: string, picture: string, file: Uint8Array) {
    return this.ask<null>('PUT', `${drawing(id)}/pictures/${encodeURIComponent(picture)}`, { file })
  }

  renameDrawing(id: string, name: string) {
    return this.ask<DrawingInfo>('PATCH', drawing(id), { body: { name } })
  }

  moveDrawing(id: string, folder: string | null) {
    return this.ask<null>('POST', `${drawing(id)}/move`, { body: { folder } })
  }

  removeDrawing(id: string) {
    return this.ask<null>('DELETE', drawing(id))
  }

  restoreDrawing(id: string) {
    return this.ask<null>('POST', `${drawing(id)}/restore`)
  }

  listVersions(id: string) {
    return this.ask<VersionInfo[]>('GET', `${drawing(id)}/versions`)
  }

  readVersion(id: string, version: string) {
    return this.ask<LiveDocument>('GET', `${drawing(id)}/versions/${encodeURIComponent(version)}`)
  }

  saveVersion(id: string, name: string, isAutomatic: boolean) {
    return this.ask<null>('POST', `${drawing(id)}/versions`, { body: { name, isAutomatic } })
  }

  nameVersion(id: string, version: string, name: string) {
    return this.ask<null>('PATCH', `${drawing(id)}/versions/${encodeURIComponent(version)}`, { body: { name } })
  }

  removeVersion(id: string, version: string) {
    return this.ask<null>('DELETE', `${drawing(id)}/versions/${encodeURIComponent(version)}`)
  }

  listComments(id: string) {
    return this.ask<Thread[]>('GET', `${drawing(id)}/comments`)
  }

  addComment(id: string, text: string, mentions: readonly string[], anchor: Anchor) {
    return this.ask<{ id: string }>('POST', `${drawing(id)}/comments`, { body: { text, mentions, anchor } })
  }

  replyToComment(id: string, thread: string, text: string, mentions: readonly string[]) {
    return this.ask<null>('POST', `${drawing(id)}/comments/${encodeURIComponent(thread)}/replies`, { body: { text, mentions } })
  }

  resolveComment(id: string, thread: string, isResolved: boolean) {
    return this.ask<null>('PUT', `${drawing(id)}/comments/${encodeURIComponent(thread)}/resolved`, { body: { isResolved } })
  }

  removeComment(id: string, comment: string) {
    return this.ask<null>('DELETE', `${drawing(id)}/comments/${encodeURIComponent(comment)}`)
  }

  listPeople(id: string) {
    return this.ask<Person[]>('GET', `${drawing(id)}/people`)
  }

  listMentions() {
    return this.ask<Mention[]>('GET', '/api/mentions')
  }

  seeMentions(thread: string | null) {
    return this.ask<null>('POST', '/api/mentions/seen', { body: { thread } })
  }

  askToEdit(id: string) {
    return this.ask<null>('POST', `${drawing(id)}/requests`)
  }

  listRequests() {
    return this.ask<EditRequest[]>('GET', '/api/requests')
  }

  answerRequest(id: string, person: string, isAllowed: boolean) {
    return this.ask<null>('PUT', `${drawing(id)}/requests/${encodeURIComponent(person)}`, { body: { isAllowed } })
  }

  listFolders() {
    return this.ask<FolderInfo[]>('GET', '/api/folders')
  }

  createFolder(name: string, parent: string | null) {
    return this.ask<FolderInfo>('POST', '/api/folders', { body: { name, parent } })
  }

  renameFolder(id: string, name: string) {
    return this.ask<null>('PATCH', item('folder', id), { body: { name } })
  }

  moveFolder(id: string, parent: string | null) {
    return this.ask<null>('POST', `${item('folder', id)}/move`, { body: { parent } })
  }

  arrange(items: readonly string[]) {
    return this.ask<null>('PUT', '/api/order', { body: { items } })
  }

  removeFolder(id: string) {
    return this.ask<null>('DELETE', item('folder', id))
  }

  listMembers(kind: SharedKind, id: string) {
    return this.ask<Member[]>('GET', `${item(kind, id)}/members`)
  }

  share(kind: SharedKind, id: string, person: string, role: Role) {
    return this.ask<null>('PUT', `${item(kind, id)}/members/${encodeURIComponent(person)}`, { body: { role } })
  }

  unshare(kind: SharedKind, id: string, person: string) {
    return this.ask<null>('DELETE', `${item(kind, id)}/members/${encodeURIComponent(person)}`)
  }
}

const item = (kind: SharedKind, id: string) => `/api/${kind === 'folder' ? 'folders' : 'drawings'}/${encodeURIComponent(id)}`
const drawing = (id: string) => item('drawing', id)
