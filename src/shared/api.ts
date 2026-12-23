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
  readonly data: Uint8Array
  readonly overwriteChanges?: boolean
}

/** The only surface the renderer can use to reach the desktop side of the app. */
export interface DuranvaApi {
  getVersion(): Promise<string>
  /** Raises a normal paste event, as if the user had pressed Ctrl+V. */
  paste(): Promise<void>

  listFiles(): Promise<{ recent: FileInfo[]; drafts: DraftInfo[] }>
  /** Opens a file the user has used before, or asks for one. */
  openFile(path: string | null): Promise<OpenResult>
  saveFile(request: SaveRequest): Promise<SaveResult>
  forgetRecent(path: string): Promise<void>
  readDraft(id: string): Promise<Uint8Array | null>
  writeDraft(id: string, data: Uint8Array): Promise<void>
  /** Moves a draft to the Recycle Bin, or deletes it once it has been saved as a file. */
  removeDraft(id: string, recycle: boolean): Promise<void>

  /** The file that Windows asked the app to open, if there is one waiting. */
  takeRequestedFile(): Promise<string | null>
  onFileRequested(listener: () => void): void
  /** Called before the window closes. It closes once the returned promise settles. */
  onClosing(save: () => Promise<void>): void
}

export const channels = {
  getVersion: 'app:get-version',
  paste: 'edit:paste',
  listFiles: 'files:list',
  openFile: 'files:open',
  saveFile: 'files:save',
  forgetRecent: 'files:forget-recent',
  readDraft: 'drafts:read',
  writeDraft: 'drafts:write',
  removeDraft: 'drafts:remove',
  takeRequestedFile: 'files:take-requested',
  fileRequested: 'files:requested',
  closing: 'window:closing',
  readyToClose: 'window:ready-to-close'
} as const
