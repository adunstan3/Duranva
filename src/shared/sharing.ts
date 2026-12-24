import type { LiveDocument } from '../renderer/src/live/change'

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
  /** Where the person who asked put it among the others. Null if they never did. */
  readonly place: number | null
  /** The names of all owners, also through folders. */
  readonly owners: readonly string[]
}

export interface FolderInfo {
  readonly id: string
  readonly name: string
  /** Also through the folders around it. */
  readonly role: Role
  /** The folder it's in, if the person who asked can see that one. */
  readonly parent: string | null
  readonly place: number | null
  readonly owners: readonly string[]
}

/** How a drawing on the server was before. */
export interface VersionInfo {
  readonly id: string
  /** Null for one that the server kept by itself. */
  readonly name: string | null
  /** Whether it's deleted after a while. */
  readonly isAutomatic: boolean
  readonly time: string
  /** Who had changed it last, or who gave it its name. */
  readonly person: string
  readonly marking: string
}

/** Where a comment is. */
export interface Anchor {
  /** What it's about, or null for a spot on the canvas. */
  readonly element: string | null
  /** Within the element, as a part of its size, so that it moves along. */
  readonly x: number
  readonly y: number
  /** On the canvas, for when there's no element or it's gone. */
  readonly fallback: { readonly x: number; readonly y: number }
}

type Named = Pick<Person, 'id' | 'name'>

export interface Comment {
  readonly id: string
  /** With the number of their colour in this drawing. */
  readonly person: Named & { readonly colour: number }
  readonly text: string
  readonly time: string
  readonly mentions: readonly Named[]
}

/** A comment with its replies. Has the ID of the first one. */
export interface Thread {
  readonly id: string
  readonly anchor: Anchor
  readonly isResolved: boolean
  readonly comments: readonly Comment[]
}

/** Somewhere that someone was called by name. */
export interface Mention {
  readonly comment: string
  readonly thread: string
  readonly drawing: string
  /** The name of the drawing. */
  readonly name: string
  /** Who wrote it. */
  readonly person: string
  readonly text: string
  readonly time: string
  readonly isSeen: boolean
}

/** Someone who can only look at a drawing and would like to edit it. */
export interface EditRequest {
  readonly drawing: string
  /** The name of the drawing. */
  readonly name: string
  readonly person: Named
  readonly time: string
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
  /** As a file, how it is now. */
  downloadDrawing(id: string): Promise<Answer<Uint8Array>>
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

  listVersions(drawing: string): Promise<Answer<VersionInfo[]>>
  readVersion(drawing: string, version: string): Promise<Answer<LiveDocument>>
  /** Keeps the drawing as the server has it now. */
  saveVersion(drawing: string, name: string, isAutomatic: boolean): Promise<Answer<null>>
  nameVersion(drawing: string, version: string, name: string): Promise<Answer<null>>
  removeVersion(drawing: string, version: string): Promise<Answer<null>>

  listComments(drawing: string): Promise<Answer<Thread[]>>
  /** `mentions` are the IDs of people. Those who can't see the drawing are left out. */
  addComment(drawing: string, text: string, mentions: readonly string[], anchor: Anchor): Promise<Answer<{ readonly id: string }>>
  replyToComment(drawing: string, thread: string, text: string, mentions: readonly string[]): Promise<Answer<null>>
  resolveComment(drawing: string, thread: string, isResolved: boolean): Promise<Answer<null>>
  removeComment(drawing: string, comment: string): Promise<Answer<null>>
  /** Everyone who can open a drawing, also through its folder. */
  listPeople(drawing: string): Promise<Answer<Person[]>>
  listMentions(): Promise<Answer<Mention[]>>
  /** Shows the owners that this person would like to edit. */
  askToEdit(drawing: string): Promise<Answer<null>>
  /** Those that this person can answer. */
  listRequests(): Promise<Answer<EditRequest[]>>
  answerRequest(drawing: string, person: string, isAllowed: boolean): Promise<Answer<null>>
  /** In one thread, or all of them. */
  seeMentions(thread: string | null): Promise<Answer<null>>

  listFolders(): Promise<Answer<FolderInfo[]>>
  createFolder(name: string, parent: string | null): Promise<Answer<FolderInfo>>
  renameFolder(id: string, name: string): Promise<Answer<null>>
  moveFolder(id: string, parent: string | null): Promise<Answer<null>>
  removeFolder(id: string): Promise<Answer<null>>
  /** Puts drawings and folders in this order, for this person alone. */
  arrange(items: readonly string[]): Promise<Answer<null>>

  listMembers(kind: SharedKind, id: string): Promise<Answer<Member[]>>
  share(kind: SharedKind, id: string, person: string, role: Role): Promise<Answer<null>>
  unshare(kind: SharedKind, id: string, person: string): Promise<Answer<null>>
}

/** Everything the page may ask of the server, and nothing else. */
export const serverMethods = [
  'getStatus', 'signIn', 'signOut', 'searchPeople',
  'listDrawings', 'createDrawing', 'renameDrawing', 'downloadDrawing', 'moveDrawing', 'removeDrawing', 'restoreDrawing',
  'connect', 'send', 'disconnect', 'readPicture', 'addPicture',
  'listVersions', 'readVersion', 'saveVersion', 'nameVersion', 'removeVersion',
  'listComments', 'addComment', 'replyToComment', 'resolveComment', 'removeComment', 'listPeople', 'listMentions', 'seeMentions',
  'askToEdit', 'listRequests', 'answerRequest',
  'listFolders', 'createFolder', 'renameFolder', 'moveFolder', 'removeFolder', 'arrange',
  'listMembers', 'share', 'unshare'
] as const satisfies readonly (keyof ServerApi)[]
