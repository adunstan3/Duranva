import type { Answer, DrawingInfo, FolderInfo, Member, Person, Role, ServerApi, ServerStatus, SharedKind } from './sharing'

const longestWait = 30_000

type Fetch = (url: string, init: RequestInit) => Promise<Response>

interface Request {
  readonly body?: object
  readonly file?: Uint8Array
  readonly headers?: Record<string, string>
}

/** Talks to the server. The desktop app uses this outside the page, so that the page never holds the sign-in. */
export class ServerClient implements ServerApi {
  private token: string | null = null

  constructor(
    private readonly address: string | null,
    private readonly fetch: Fetch
  ) {}

  private async send(method: string, path: string, { body, file, headers }: Request = {}): Promise<Answer<Response>> {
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
    const answer = await this.send(method, path, request)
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
  }

  searchPeople(text: string) {
    return this.ask<Person[]>('POST', '/api/people/search', { body: { text } })
  }

  listDrawings() {
    return this.ask<DrawingInfo[]>('GET', '/api/drawings')
  }

  async readDrawing(id: string): Promise<Answer<{ info: DrawingInfo; data: Uint8Array }>> {
    const content = await this.send('GET', `${drawing(id)}/content`)
    if (!content.ok) return content
    const info = await this.ask<DrawingInfo>('GET', drawing(id))
    if (!info.ok) return info
    try {
      const data = new Uint8Array(await content.value.arrayBuffer())
      // Someone can have saved in between. This is the revision that was read.
      const revision = Number(content.value.headers.get('etag')?.replaceAll('"', ''))
      return { ok: true, value: { info: { ...info.value, revision }, data } }
    } catch {
      return { ok: false, status: 0, message: 'The connection to the server was lost.' }
    }
  }

  createDrawing(name: string, file: Uint8Array, folder: string | null) {
    return this.ask<DrawingInfo>('POST', '/api/drawings', { file, headers: { 'duranva-name': encodeURIComponent(name), ...(folder ? { 'duranva-folder': folder } : {}) } })
  }

  async saveDrawing(id: string, file: Uint8Array, revision: number | null): Promise<Answer<DrawingInfo>> {
    if (revision === null) {
      const now = await this.ask<DrawingInfo>('GET', drawing(id))
      if (!now.ok) return now
      revision = now.value.revision
    }
    return this.ask<DrawingInfo>('PUT', `${drawing(id)}/content`, { file, headers: { 'if-match': `"${revision}"` } })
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

  listFolders() {
    return this.ask<FolderInfo[]>('GET', '/api/folders')
  }

  createFolder(name: string) {
    return this.ask<FolderInfo>('POST', '/api/folders', { body: { name } })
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
