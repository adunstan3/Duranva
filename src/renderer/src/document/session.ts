import type { DuranvaApi, FileInfo, SaveRequest, SaveResult } from '../../../shared/api'
import { fileMark, markedName } from '../../../shared/fileNames'
import type { Answer, DrawingInfo } from '../../../shared/sharing'
import type { Editor } from '../editor/editor'
import { emptyScene, type Scene } from '../scene/model'
import { defaultSettings } from '../scene/settings'
import { refusalIn } from '../scene/marking'
import { getServer } from './server'
import { decodeDrawing, encodeDrawing, UnreadableFileError } from './drva'

/** Where the open drawing is kept: in a file, on the server, or as a draft until the user picks one. */
type Location = { readonly file: FileInfo } | { readonly draftId: string } | { readonly shared: DrawingInfo }

/** Null for a draft, which has no name yet. */
export const locationName = (location: Location | null): string | null =>
  !location ? null : 'file' in location ? location.file.name : 'shared' in location ? location.shared.name : null

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'conflict' | 'failed'

export interface SessionState {
  /** Null while the home screen is showing. */
  readonly location: Location | null
  readonly status: SaveStatus
  readonly error: string | null
  /** Good news, shown for a few seconds. */
  readonly message: string | null
}

const autosaveDelay = 1500
const messageTime = 6000
/** Before trying again when the server can't be reached. */
const retryDelay = 5000

const markOf = ({ settings }: Scene) => fileMark(settings.marking?.text)

const failed = (error: unknown) => ({ status: 'failed' as const, message: String(error) })

/** Opens, saves and autosaves the drawing in the editor. */
export class DocumentSession {
  private state: SessionState = { location: null, status: 'saved', error: null, message: null }
  private savedScene: Scene = emptyScene
  private lastSeen: Scene = emptyScene
  private timer: ReturnType<typeof setTimeout> | undefined
  /** Saves run one at a time, in order. */
  private queue: Promise<unknown> = Promise.resolve()
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly editor: Editor,
    private readonly api: DuranvaApi
  ) {
    editor.subscribe(() => this.onEdit())
  }

  readonly getState = (): SessionState => this.state

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(changes: Partial<SessionState>): void {
    this.state = { ...this.state, ...changes }
    for (const listener of this.listeners) listener()
  }

  private get hasChanges(): boolean {
    return this.state.location !== null && this.editor.getState().scene !== this.savedScene
  }

  private onEdit(): void {
    // Panning and selecting also notify, and mustn't keep putting off a save.
    const { scene } = this.editor.getState()
    if (scene === this.lastSeen) return
    this.lastSeen = scene
    this.scheduleSave()
  }

  private scheduleSave(): void {
    if (!this.hasChanges || this.state.status === 'conflict') return
    if (this.state.status === 'saved') this.set({ status: 'unsaved' })
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), autosaveDelay)
  }

  /** Tells the user about a problem that doesn't affect saving. */
  readonly report = (error: unknown): void => {
    // The main process keeps these for feedback reports.
    console.error(error)
    this.set({ error: error instanceof Error ? error.message : String(error) })
  }

  tell(message: string): void {
    this.set({ message })
    setTimeout(() => this.state.message === message && this.set({ message: null }), messageTime + message.length * 40)
  }

  dismissError(): void {
    this.set({ error: null })
  }

  /** Saves any waiting changes to wherever the drawing is kept. Returns whether everything is safe. */
  flush(overwriteChanges = false): Promise<boolean> {
    clearTimeout(this.timer)
    return this.enqueue(async () => {
      const { location, status } = this.state
      if (!location || !this.hasChanges) return true
      if (status === 'conflict' && !overwriteChanges) return false
      const { scene } = this.editor.getState()
      this.set({ status: 'saving' })
      const data = encodeDrawing(scene)
      if ('draftId' in location) {
        try {
          await this.api.writeDraft(location.draftId, data)
          return this.markSaved(scene, location)
        } catch (error) {
          return this.markFailed(String(error))
        }
      }
      if ('shared' in location) return this.saveShared(location.shared, scene, data, overwriteChanges, status === 'failed')
      const { path, name } = location.file
      return this.handleSave(await this.write({ path, suggestedName: name, data, overwriteChanges }), scene)
    })
  }

  private async saveShared({ id, revision }: DrawingInfo, scene: Scene, data: Uint8Array, overwriteChanges: boolean, hadFailed: boolean): Promise<boolean> {
    const answer = await this.api.server.saveDrawing(id, data, overwriteChanges ? null : revision).catch((error): Answer<DrawingInfo> => ({ ok: false, ...failed(error), status: 0 }))
    if (answer.ok) {
      // The reason it failed before is gone.
      if (hadFailed) this.set({ error: null })
      return this.markSaved(scene, { shared: answer.value })
    }
    if (answer.status === 409) {
      this.set({ status: 'conflict' })
      return false
    }
    this.markFailed(answer.message)
    // It's often only a moment without a connection.
    if (answer.status === 0) this.timer = setTimeout(() => void this.flush(), retryDelay)
    return false
  }

  /**
   * Asks where to save, then keeps the drawing there from now on. A shared drawing stays on the
   * server, and the file is a copy, unless the changes couldn't be saved there.
   */
  saveAs(name = 'Untitled'): Promise<boolean> {
    this.editor.finishEditing()
    return this.enqueue(async () => {
      const { location } = this.state
      if (!location) return false
      const { scene } = this.editor.getState()
      const mark = markOf(scene)
      const suggestedName = markedName(locationName(location) ?? name, mark)
      const result = await this.write({ path: null, suggestedName, mark, data: encodeDrawing(scene) })
      if ('shared' in location && result.status === 'saved' && this.state.status !== 'conflict' && this.state.status !== 'failed') {
        this.tell(`A copy is now in the file “${result.file.name}”. This is still the shared drawing.`)
        return true
      }
      const saved = this.handleSave(result, scene)
      if (saved && 'draftId' in location) await this.api.removeDraft(location.draftId, false)
      return saved
    })
  }

  /** Renames the file, keeping its classification in the name. A draft has no file yet, so that asks where to save it. */
  async rename(name: string): Promise<void> {
    if (!name) return
    const { location } = this.state
    if (location && 'draftId' in location) return void (await this.saveAs(name.replace(/[\\/:*?"<>|]/g, '-')))
    if (!(await this.flush())) return
    if (location && 'shared' in location) {
      const answer = await this.api.server.renameDrawing(location.shared.id, name)
      if (!answer.ok) return this.set({ error: `This drawing couldn't be renamed. ${answer.message}` })
      const { location: now } = this.state
      // Saving can have gone on in the meantime.
      if (now && 'shared' in now) this.set({ location: { shared: { ...now.shared, name: answer.value.name } } })
      return
    }
    await this.enqueue(async () => {
      const { location } = this.state
      if (!location || !('file' in location)) return
      const result = await this.api.renameFile(location.file.path, markedName(name, markOf(this.editor.getState().scene))).catch(failed)
      if (result.status === 'saved') this.set({ location: { file: result.file } })
      else if (result.status === 'failed') this.set({ error: `This file couldn't be renamed. ${result.message}` })
    })
  }

  async save(): Promise<boolean> {
    this.editor.finishEditing()
    const { location } = this.state
    if (location && 'draftId' in location) return this.saveAs()
    if (!(await this.flush())) return false
    // The classification may have changed since the file got its name.
    if (location && 'file' in location) {
      const { name } = location.file
      const marked = markedName(name, markOf(this.editor.getState().scene))
      if (marked !== name) {
        await this.rename(name)
        if (this.fileName === marked) this.tell(`The file is now called “${marked}”, to match its classification.`)
      }
    }
    return true
  }

  private get fileName(): string | null {
    const { location } = this.state
    return location && 'file' in location ? location.file.name : null
  }

  private write(request: SaveRequest): Promise<SaveResult> {
    return this.api.saveFile(request).catch(failed)
  }

  private handleSave(result: SaveResult, scene: Scene): boolean {
    switch (result.status) {
      case 'saved':
        return this.markSaved(scene, { file: result.file })
      case 'cancelled':
        this.set({ status: this.hasChanges ? 'unsaved' : 'saved' })
        return false
      case 'conflict':
        this.set({ status: 'conflict' })
        return false
      case 'failed':
        return this.markFailed(result.message)
    }
  }

  private markSaved(scene: Scene, location: Location): true {
    this.savedScene = scene
    this.set({ location, status: this.hasChanges ? 'unsaved' : 'saved' })
    // Goes round again if something changed while saving.
    this.scheduleSave()
    return true
  }

  private markFailed(message: string): false {
    this.set({ status: 'failed', error: `This drawing couldn't be saved. ${message}` })
    return false
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task)
    this.queue = result.catch(() => {})
    return result
  }

  /** Makes sure nothing is lost before the open drawing is replaced. */
  private async leave(): Promise<boolean> {
    this.editor.finishEditing()
    return this.flush()
  }

  async goHome(): Promise<void> {
    if (await this.leave()) this.show(null, emptyScene)
  }

  /** Starts a drawing, blank or from a template. */
  async createNew(template?: Scene): Promise<void> {
    if (!(await this.leave())) return
    this.show({ draftId: crypto.randomUUID() }, emptyScene)
    if (template) this.editor.load({ ...template, settings: { ...template.settings, template: null, marking: template.settings.marking ?? defaultSettings.marking } })
  }

  /** Opens a known file, or asks for one. */
  async open(path: string | null = null): Promise<void> {
    if (!(await this.leave())) return
    const result = await this.api.openFile(path).catch(failed)
    if (result.status === 'failed') this.set({ error: `That drawing couldn't be opened. ${result.message}` })
    if (result.status === 'opened') this.load(result.data, { file: result.file })
  }

  async openDraft(id: string): Promise<void> {
    if (!(await this.leave())) return
    const data = await this.api.readDraft(id)
    if (data) this.load(data, { draftId: id })
    else this.set({ error: "That draft couldn't be opened." })
  }

  async openShared(id: string): Promise<void> {
    if (!(await this.leave())) return
    const answer = await this.api.server.readDrawing(id)
    if (answer.ok) this.load(answer.value.data, { shared: answer.value.info })
    else this.set({ error: `That drawing couldn't be opened. ${answer.message}` })
  }

  /** Puts a copy on the server and opens that. Returns why it couldn't, if so. */
  async upload(name: string, folder: string | null, accepted: readonly string[]): Promise<string | null> {
    if (!(await this.leave())) return "Your latest changes couldn't be saved on this computer first."
    const { scene } = this.editor.getState()
    // Checked before anything is sent.
    const refusal = refusalIn(scene, accepted)
    if (refusal) return refusal
    const data = encodeDrawing(scene)
    const answer = await this.api.server.createDrawing(name, data, folder)
    if (!answer.ok) return answer.message
    this.load(data, { shared: answer.value })
    return null
  }

  private load(data: Uint8Array, location: Location): void {
    try {
      this.show(location, decodeDrawing(data))
    } catch (error) {
      if (!(error instanceof UnreadableFileError)) throw error
      this.set({ error: error.message })
    }
  }

  private show(location: Location | null, scene: Scene): void {
    clearTimeout(this.timer)
    this.savedScene = scene
    this.lastSeen = scene
    this.set({ location, status: 'saved', error: null })
    const server = getServer()
    const isShared = location !== null && 'shared' in location
    this.editor.load(scene, {
      isReadOnly: isShared && location.shared.role === 'viewer',
      // Without a list nothing new is allowed, because the server would refuse it anyway.
      accepted: isShared ? (server.status === 'signed-in' ? server.accepted : []) : null
    })
  }

  /** Called as the window closes. Throws if the latest changes aren't safe. */
  async close(): Promise<void> {
    if (await this.leave()) return
    throw new Error(
      this.state.status === 'conflict'
        ? 'Someone else has changed the file since you opened it.'
        : (this.state.error ?? 'Unknown problem.')
    )
  }
}
