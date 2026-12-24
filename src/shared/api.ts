import type { AgentsApi } from './agents'
import type { ServerApi } from './sharing'

export interface FileInfo {
  readonly path: string
  readonly name: string
  /** Milliseconds since 1970. */
  readonly modified: number
}

/** Work that hasn't been saved to a file yet. The app keeps it safe by itself. */
export interface DraftInfo {
  readonly id: string
  readonly modified: number
}

export type OpenResult =
  | { readonly status: 'opened'; readonly file: FileInfo; readonly data: Uint8Array }
  | { readonly status: 'cancelled' }
  | { readonly status: 'failed'; readonly message: string }

export type SaveResult =
  | { readonly status: 'saved'; readonly file: FileInfo }
  | { readonly status: 'cancelled' }
  /** Someone else changed the file since it was opened, so it was left alone. */
  | { readonly status: 'conflict' }
  | { readonly status: 'failed'; readonly message: string }

export interface SaveRequest {
  /** Null asks the user where to save. */
  readonly path: string | null
  readonly suggestedName: string
  /** The classification that has to be in the name of a new file. */
  readonly mark?: string | null
  readonly data: Uint8Array
  readonly overwriteChanges?: boolean
}

export type ExportType = 'drva' | 'png' | 'pdf' | 'svg' | 'pptx' | 'tex' | 'drvapack' | 'zip'

export interface ExportFile {
  /** Without its extension. */
  readonly name: string
  readonly data: Uint8Array
}

export type ExportResult =
  | { readonly status: 'done'; readonly path?: string }
  | { readonly status: 'cancelled' }
  | { readonly status: 'failed'; readonly message: string }

/** One of the user's own library items, stored as a small drawing. */
export interface LibraryFile {
  readonly id: string
  readonly data: Uint8Array
}

/** What goes with a feedback report. */
export interface Diagnostics {
  readonly system: string
  readonly log: string
}

export type RecordingType = 'mp4' | 'webm'

export type UpdateState =
  | { readonly status: 'idle' | 'checking' | 'current' }
  | { readonly status: 'available'; readonly version: string; readonly notes: readonly string[] }
  | { readonly status: 'downloading'; readonly version: string; readonly notes: readonly string[]; readonly percent: number }
  | { readonly status: 'failed'; readonly message: string }

export type DemoState =
  | { readonly status: 'off' }
  /** `invitations` are the addresses for others on the network, if they may join. */
  | { readonly status: 'running'; readonly address: string; readonly invitations: readonly string[] }
  | { readonly status: 'joined'; readonly address: string }

/** A server with made-up people, for testers. Goes before the final version. */
export interface DemoApi {
  getState(): Promise<DemoState>
  start(isShared: boolean): Promise<DemoState>
  join(address: string): Promise<DemoState>
  stop(): Promise<DemoState>
  openWebsite(): Promise<void>
}

/** The only surface the renderer can use to reach the desktop side of the app. */
export interface DuranvaApi {
  /** Whether this runs in a browser. There, everything but unsent work is on the server. */
  readonly isWebsite: boolean
  /** Drawings that are shared through a server. */
  readonly server: ServerApi
  /** Null on the website. */
  readonly demo: DemoApi | null
  /** AI programs on this computer. Null on the website. */
  readonly agents: AgentsApi | null
  /** Hears what arrives on the connections that `server.connect` opens. */
  onLive(listener: (key: string, message: object) => void): void
  getVersion(): Promise<string>
  /** Whether the internet can be reached. */
  isOnline(): Promise<boolean>
  /** Raises a normal paste event, as if the user had pressed Ctrl+V. */
  paste(): Promise<void>

  listFiles(): Promise<{ recent: FileInfo[]; drafts: DraftInfo[] }>
  /** Opens a file the user has used before, or asks for one. */
  openFile(path: string | null): Promise<OpenResult>
  saveFile(request: SaveRequest): Promise<SaveResult>
  /** Gives a file another name in the same folder. */
  renameFile(path: string, name: string): Promise<SaveResult>
  /** Makes a copy next to a file that the user has used before. */
  duplicateFile(path: string): Promise<SaveResult>
  forgetRecent(path: string): Promise<void>
  readDraft(id: string): Promise<Uint8Array | null>
  writeDraft(id: string, data: Uint8Array): Promise<void>
  /** Moves a draft to the Recycle Bin, or deletes it once it has been saved as a file. */
  removeDraft(id: string, recycle: boolean): Promise<void>

  /**
   * Asks where to save one file, or for a folder to put several in. If the name that's chosen lacks
   * the classification in `mark`, that's added.
   */
  exportFiles(type: ExportType, files: readonly ExportFile[], mark?: string | null): Promise<ExportResult>
  exportPdf(name: string, html: string, mark?: string | null): Promise<ExportResult>
  /** Opens the Windows print dialog. */
  print(html: string, landscape: boolean): Promise<ExportResult>

  /** Marks how much each pixel of a small picture belongs to its subject. */
  findSubject(pixels: Uint8Array): Promise<Uint8Array>

  getDiagnostics(): Promise<Diagnostics>
  /** Loads the interface again, after it failed. */
  restartWindow(): Promise<void>

  /** Fills the screen while presenting. */
  setFullScreen(on: boolean, edgeColour?: string): Promise<void>
  /** Matches the minimise, maximise and close buttons, which Windows draws, to the top bar. */
  setTitleBarColours(background: string, symbols: string): Promise<void>

  /** A picture of what the window shows, as a PNG. */
  captureWindow(): Promise<Uint8Array<ArrayBuffer>>

  listLibrary(): Promise<LibraryFile[]>
  saveLibraryItem(item: LibraryFile): Promise<void>
  removeLibraryItem(id: string): Promise<void>

  /** Recordings are kept by the app until they're saved somewhere or removed. */
  startRecording(type: RecordingType): Promise<string>
  writeRecording(name: string, data: Uint8Array): Promise<void>
  listRecordings(): Promise<string[]>
  saveRecording(name: string): Promise<ExportResult>
  /** Moves a recording to the Recycle Bin. */
  removeRecording(name: string): Promise<void>

  getUpdateState(): Promise<UpdateState>
  onUpdateChanged(listener: (state: UpdateState) => void): () => void
  /** A quiet check says nothing when there's no connection. */
  checkForUpdates(quietly: boolean): Promise<void>
  /** Downloads the update, saves the user's work, then restarts into the new version. */
  installUpdate(): Promise<void>
  /** The same, from an installer the user picks. */
  installUpdateFile(): Promise<void>
  /** The version that was used before this one, if it's possible to go back to it. */
  getPreviousVersion(): Promise<string | null>
  installPreviousVersion(): Promise<void>

  /** The file that Windows asked the app to open, if there is one waiting. */
  takeRequestedFile(): Promise<string | null>
  onFileRequested(listener: () => void): void
  /**
   * Called before the window closes. It closes once the returned promise settles. A browser doesn't
   * wait, but asks first if `isSafe` says that something isn't stored.
   */
  onClosing(save: () => Promise<void>, isSafe: () => boolean): void
}

export const channels = {
  getVersion: 'app:get-version',
  isOnline: 'app:is-online',
  server: 'server:ask',
  live: 'server:live',
  getDemo: 'demo:get',
  startDemo: 'demo:start',
  joinDemo: 'demo:join',
  stopDemo: 'demo:stop',
  openDemoWebsite: 'demo:open-website',
  getAgents: 'agents:get',
  changeAgents: 'agents:change',
  chooseAgentFolder: 'agents:choose-folder',
  listAgentFiles: 'agents:list-files',
  saveAgentFile: 'agents:save-file',
  agentMessage: 'agents:message',
  agentAnswer: 'agents:answer',
  paste: 'edit:paste',
  listFiles: 'files:list',
  openFile: 'files:open',
  saveFile: 'files:save',
  findSubject: 'images:find-subject',
  renameFile: 'files:rename',
  duplicateFile: 'files:duplicate',
  forgetRecent: 'files:forget-recent',
  readDraft: 'drafts:read',
  writeDraft: 'drafts:write',
  removeDraft: 'drafts:remove',
  exportFiles: 'export:files',
  exportPdf: 'export:pdf',
  print: 'export:print',
  getDiagnostics: 'app:diagnostics',
  restartWindow: 'window:restart',
  setFullScreen: 'window:full-screen',
  setTitleBarColours: 'window:title-bar-colours',
  captureWindow: 'window:capture',
  listLibrary: 'library:list',
  saveLibraryItem: 'library:save',
  removeLibraryItem: 'library:remove',
  startRecording: 'recordings:start',
  writeRecording: 'recordings:write',
  listRecordings: 'recordings:list',
  saveRecording: 'recordings:save',
  removeRecording: 'recordings:remove',
  getUpdateState: 'updates:get-state',
  updateChanged: 'updates:changed',
  checkForUpdates: 'updates:check',
  installUpdate: 'updates:install',
  installUpdateFile: 'updates:install-file',
  getPreviousVersion: 'updates:previous',
  installPreviousVersion: 'updates:install-previous',
  takeRequestedFile: 'files:take-requested',
  fileRequested: 'files:requested',
  closing: 'window:closing',
  readyToClose: 'window:ready-to-close'
} as const
