/** What someone may do with a drawing or folder, from least to most. */
export const roles = ['viewer', 'editor', 'owner'] as const
export type Role = (typeof roles)[number]

export interface Person {
  readonly id: string
  readonly name: string
  readonly email: string
}

export interface Member extends Person {
  readonly role: Role
}

/** A drawing on the server. */
export interface DrawingInfo {
  readonly id: string
  readonly name: string
  readonly folder: string | null
  readonly marking: string
  /** Goes up with every save. */
  readonly revision: number
  readonly changedAt: string
  readonly changedBy: string
  readonly deletedAt: string | null
  /** What the person who asked may do with it. */
  readonly role: Role
}

export interface FolderInfo {
  readonly id: string
  readonly name: string
  readonly role: Role
}

export type SharedKind = 'drawing' | 'folder'

export type ServerStatus =
  /** This copy of the app doesn't know of a server. */
  | { readonly status: 'none' | 'unreachable' }
  /** With the made-up people of a local server to choose from. */
  | { readonly status: 'signed-out'; readonly people: readonly Person[] }
  /** `accepted` holds the classifications that may be on the server, in capitals. */
  | { readonly status: 'signed-in'; readonly person: Person; readonly accepted: readonly string[] }

/** `status` is that of HTTP, or 0 if there was no answer. */
export type Answer<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly status: number; readonly message: string }

export interface ServerApi {
  getStatus(): Promise<ServerStatus>
  signIn(id: string): Promise<Answer<null>>
  signOut(): Promise<void>
  searchPeople(text: string): Promise<Answer<Person[]>>

  listDrawings(): Promise<Answer<DrawingInfo[]>>
  createDrawing(name: string, data: Uint8Array, folder: string | null): Promise<Answer<DrawingInfo>>
  renameDrawing(id: string, name: string): Promise<Answer<DrawingInfo>>
  moveDrawing(id: string, folder: string | null): Promise<Answer<null>>
  removeDrawing(id: string): Promise<Answer<null>>
  restoreDrawing(id: string): Promise<Answer<null>>

  /**
   * Opens a connection to work on a drawing together. What arrives goes to the listener, with this key.
   * The sign-in is added to the opening message here, so that the page never has it.
   */
  connect(key: string, opening: object): Promise<void>
  send(key: string, message: object): Promise<void>
  disconnect(key: string): Promise<void>
  readPicture(drawing: string, id: string): Promise<Answer<Uint8Array>>
  addPicture(drawing: string, id: string, content: Uint8Array): Promise<Answer<null>>

  listFolders(): Promise<Answer<FolderInfo[]>>
  createFolder(name: string): Promise<Answer<FolderInfo>>
  removeFolder(id: string): Promise<Answer<null>>

  listMembers(kind: SharedKind, id: string): Promise<Answer<Member[]>>
  share(kind: SharedKind, id: string, person: string, role: Role): Promise<Answer<null>>
  unshare(kind: SharedKind, id: string, person: string): Promise<Answer<null>>
}

/** Everything the page may ask of the server, and nothing else. */
export const serverMethods = [
  'getStatus', 'signIn', 'signOut', 'searchPeople',
  'listDrawings', 'createDrawing', 'renameDrawing', 'moveDrawing', 'removeDrawing', 'restoreDrawing',
  'connect', 'send', 'disconnect', 'readPicture', 'addPicture',
  'listFolders', 'createFolder', 'removeFolder',
  'listMembers', 'share', 'unshare'
] as const satisfies readonly (keyof ServerApi)[]
