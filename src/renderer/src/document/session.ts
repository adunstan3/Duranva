import type { ExportFile, DuranvaApi, FileInfo, SaveRequest, SaveResult } from '../../../shared/api'
import { fileMark, markedName } from '../../../shared/fileNames'
import type { DrawingInfo } from '../../../shared/sharing'
import type { Editor, Limits } from '../editor/editor'
import { LiveDrawing, type Link } from '../live/drawing'
import type { FromServer } from '../live/messages'
import { emptyScene, type Scene } from '../scene/model'
import { defaultSettings } from '../scene/settings'
import { refusalIn } from '../scene/marking'
import { boundsOf } from '../scene/geometry'
import { drawablesIn } from '../scene/tree'
import { anchorAt, Comments } from './comments'
import { getServer, refreshServer } from './server'
import { decodeDrawing, encodeDrawing, UnreadableFileError } from './drva'

/** Where the open drawing is kept: in a file, on the server, or as a draft until the user picks one. */
type Location = { readonly file: FileInfo } | { readonly draftId: string } | { readonly shared: DrawingInfo }

/** Null for a draft, which has no name yet. */
export const locationName = (location: Location | null): string | null =>
  !location ? null : 'file' in location ? location.file.name : 'shared' in location ? location.shared.name : null

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'offline' | 'conflict' | 'failed'

export interface SessionState {
  /** Null while the home screen is showing. */
  readonly location: Location | null
  readonly status: SaveStatus
  readonly error: string | null
  /** Good news, shown for a few seconds. */
  readonly message: string | null
  /** The connection to a shared drawing. */
  readonly live: LiveDrawing | null
  readonly comments: Comments | null
}

const autosaveDelay = 1500
const messageTime = 6000
/** How long leaving a shared drawing can wait for the server. */
const settleTime = 5000
/** Between copies on this computer while the server can't be reached. */
const rescueDelay = 1000

const markOf = ({ settings }: Scene) => fileMark(settings.marking?.text)

const failed = (error: unknown) => ({ status: 'failed' as const, message: String(error) })

/** Opens, saves and autosaves the drawing in the editor. */
export class DocumentSession {
  private state: SessionState = { location: null, status: 'saved', error: null, message: null, live: null, comments: null }
  private savedScene: Scene = emptyScene
  private lastSeen: Scene = emptyScene
  private timer: ReturnType<typeof setTimeout> | undefined
  /** A copy on this computer of what the server doesn't have yet, in case the app stops. */
  private rescue: { readonly id: string; readonly scene: Scene } | null = null
  /** The shared drawing that's being opened, or that was opened last. */
  private opening: LiveDrawing | null = null
  private rescueTimer: ReturnType<typeof setTimeout> | undefined
  /** The classification that the file's name was last made to match. */
  private namedFor: string | null = null
  /** Saves run one at a time, in order. */
  private queue: Promise<unknown> = Promise.resolve()
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly editor: Editor,
    private readonly api: DuranvaApi
  ) {
    editor.subscribe(() => this.onEdit())
    api.onLive((key, message) => {
      for (const live of new Set([this.live, this.opening])) live?.receive(key, message as FromServer)
    })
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
    const { location } = this.state
    return location !== null && !('shared' in location) && this.editor.getState().scene !== this.savedScene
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
      if (location && 'shared' in location) return this.settleShared()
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
      const { path, name } = location.file
      const isRemarked = markOf(scene) !== markOf(this.savedScene)
      const isSaved = this.handleSave(await this.write({ path, suggestedName: name, data, overwriteChanges }), scene)
      if (isSaved && isRemarked) await this.matchName(scene)
      return isSaved
    })
  }

  /** Changes to a shared drawing are sent by themselves. This waits until they've arrived. */
  private async settleShared(): Promise<boolean> {
    if (!this.live || (await this.live.settle(settleTime))) return true
    this.showLiveStatus(true)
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
      const suggestedName = markedName(locationName(location) ?? name, mark, this.namedFor)
      const result = await this.write({ path: null, suggestedName, mark, data: encodeDrawing(scene) })
      const { isWebsite } = this.api
      if (result.status === 'saved' && (isWebsite || ('shared' in location && this.state.status !== 'failed'))) {
        this.tell(isWebsite ? `A copy was downloaded as “${result.file.name}”.` : `A copy is now in the file “${result.file.name}”. This is still the shared drawing.`)
        return true
      }
      const saved = this.handleSave(result, scene)
      if (saved) this.namedFor = mark
      if ('shared' in location && !saved) this.showLiveStatus()
      if ('shared' in location && saved) {
        this.closeLive()
        this.set({ live: null, comments: null, error: null })
        this.editor.load(this.editor.getState().scene)
      }
      if (saved && 'draftId' in location) await this.api.removeDraft(location.draftId, false)
      return saved
    })
  }

  /** Saves a copy of a shared drawing to a file, without opening it. */
  async download({ id, name, marking }: Pick<DrawingInfo, 'id' | 'name' | 'marking'>): Promise<void> {
    const answer = await this.api.server.downloadDrawing(id)
    if (!answer.ok) return this.report(new Error(answer.message))
    const mark = fileMark(marking)
    const result = await this.write({ path: null, suggestedName: markedName(name.replace(/[\\/:*?"<>|]/g, '-'), mark), mark, data: answer.value })
    if (result.status === 'saved') this.tell(this.api.isWebsite ? `A copy was downloaded as “${result.file.name}”.` : `A copy is now in the file “${result.file.name}”.`)
    else if (result.status === 'failed') this.report(new Error(result.message))
  }

  /** Saves copies of several shared drawings, in a folder or as one packed file. `mark` is their highest classification. */
  async downloadAll(drawings: readonly Pick<DrawingInfo, 'id' | 'name' | 'marking'>[], mark: string | null): Promise<void> {
    const files: ExportFile[] = []
    for (const { id, name, marking } of drawings) {
      const answer = await this.api.server.downloadDrawing(id)
      if (!answer.ok) return this.report(new Error(`“${name}” couldn't be downloaded, so nothing was saved. ${answer.message}`))
      files.push({ name: markedName(name, fileMark(marking)), data: answer.value })
    }
    const result = await this.api.exportFiles('drva', files, fileMark(mark ?? undefined))
    if (result.status === 'done') this.tell(this.api.isWebsite ? `${files.length} drawings were downloaded together as “${result.path}”.` : `${files.length} copies are now in “${result.path}”.`)
    else if (result.status === 'failed') this.report(new Error(result.message))
  }

  /** Renames the file, keeping its classification in the name. A draft has no file yet, so that asks where to save it. */
  async rename(name: string): Promise<void> {
    if (!name) return
    const { location } = this.state
    if (location && 'draftId' in location && this.api.isWebsite) return this.editor.openDialog('share')
    if (location && 'draftId' in location) return void (await this.saveAs(name.replace(/[\\/:*?"<>|]/g, '-')))
    if (!(await this.flush())) return
    if (location && 'shared' in location) {
      // The new name arrives like everyone else's changes.
      const answer = await this.api.server.renameDrawing(location.shared.id, name)
      if (!answer.ok) this.set({ error: `This drawing couldn't be renamed. ${answer.message}` })
      return
    }
    await this.enqueue(() => this.renameTo(markedName(name, markOf(this.savedScene))))
  }

  private async renameTo(name: string): Promise<boolean> {
    const { location } = this.state
    if (!location || !('file' in location)) return false
    const result = await this.api.renameFile(location.file.path, name).catch(failed)
    if (result.status === 'saved') this.set({ location: { file: result.file } })
    else if (result.status === 'failed') this.set({ error: `This file couldn't be renamed. ${result.message}` })
    return result.status === 'saved'
  }

  /** The classification may have changed since the file got its name. */
  private async matchName(scene: Scene): Promise<void> {
    const { fileName } = this
    if (!fileName) return
    const mark = markOf(scene)
    const name = markedName(fileName, mark, this.namedFor)
    if (name === fileName) this.namedFor = mark
    else if (await this.renameTo(name)) {
      this.namedFor = mark
      this.tell(`The file is now called “${name}”, to match its classification.`)
    }
  }

  async save(): Promise<boolean> {
    this.editor.finishEditing()
    const { location } = this.state
    if (location && 'draftId' in location && this.api.isWebsite) {
      this.editor.openDialog('share')
      return false
    }
    if (location && 'draftId' in location) return this.saveAs()
    if (!(await this.flush())) return false
    await this.enqueue(() => this.matchName(this.savedScene))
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
  async createNew(template?: Scene, name = 'Untitled'): Promise<void> {
    if (!(await this.leave())) return
    const scene = template && { ...template, settings: { ...template.settings, template: null, marking: template.settings.marking ?? defaultSettings.marking } }
    if (this.api.isWebsite) return this.createOnServer(name, scene ?? emptyScene)
    this.show({ draftId: crypto.randomUUID() }, emptyScene)
    if (scene) this.editor.load(scene)
  }

  /** Opens a known file, or asks for one. */
  async open(path: string | null = null): Promise<void> {
    if (!(await this.leave())) return
    const result = await this.api.openFile(path).catch(failed)
    if (result.status === 'failed') this.set({ error: `That drawing couldn't be opened. ${result.message}` })
    if (result.status !== 'opened') return
    const scene = this.read(result.data)
    if (scene && this.api.isWebsite) await this.createOnServer(result.file.name, scene)
    else if (scene) this.show({ file: result.file }, scene)
  }

  async openDraft(id: string): Promise<void> {
    if (!(await this.leave())) return
    const data = await this.api.readDraft(id)
    if (!data) return this.set({ error: "That draft couldn't be opened." })
    const scene = this.read(data)
    if (scene) this.show({ draftId: id }, scene)
  }

  /** Returns why it couldn't be opened, if so. */
  async openShared(id: string, thread: string | null = null): Promise<string | null> {
    if (!(await this.leave())) return this.state.error
    const { server } = this.api
    const link: Link = {
      connect: (key, opening) => void server.connect(key, opening),
      send: (key, message) => void server.send(key, message),
      disconnect: (key) => void server.disconnect(key),
      readPicture: server.readPicture,
      addPicture: server.addPicture
    }
    const before = this.live
    const live = new LiveDrawing(id, link, {
      onScene: (scene) => this.editor.receive(scene),
      onInfo: (shared) => {
        this.set({ location: { shared } })
        this.editor.setLimits(this.limitsOf(live))
      },
      onStatus: () => this.showLiveStatus(),
      onComments: () => void this.state.comments?.refresh(),
      onRefused: (message) => this.set({ error: `Your last change was taken back. ${message}` }),
      onEnded: (message) => void this.endShared(message)
    })
    this.opening = live
    const problem = await live.open()
    if (problem) {
      this.opening = before
      this.set({ error: `That drawing couldn't be opened. ${problem}` })
      return problem
    }
    this.show({ shared: live.info }, live.scene, live)
    await this.state.comments?.refresh()
    if (thread && this.live === live) this.state.comments?.open(thread)
    return null
  }

  /** Starts a comment on what's selected, or lets the user click where it should go. */
  comment(): void {
    const { comments } = this.state
    const { scene, selection } = this.editor.getState()
    const [element] = drawablesIn(scene, selection.slice(0, 1))
    if (!element) return comments?.choosePlace()
    const { x, y, width } = boundsOf(element)
    comments?.start(anchorAt(scene, element.id, { x: x + width, y }))
  }

  /** After signing in again. */
  reconnect(): void {
    this.live?.retryNow()
  }

  private get live(): LiveDrawing | null {
    return this.state.live
  }

  private readonly limitsOf = ({ info, accepted }: LiveDrawing): Limits => ({ isReadOnly: info.role === 'viewer', accepted })

  private showLiveStatus(isLeaving = false): void {
    const { live } = this
    if (!live) return
    const isTrouble = !live.isStored && (live.isGivingTrouble || isLeaving)
    const status = isTrouble ? 'failed' : live.isOffline ? 'offline' : live.isStored ? 'saved' : 'saving'
    if (isTrouble) this.set({ status, error: `${live.problem ?? "The server doesn't answer."} Your changes will be sent once it does. Until then they're only on this computer.` })
    // The reason it failed before is gone.
    else if (status !== this.state.status) this.set({ status, ...(this.state.status === 'failed' ? { error: null } : {}) })
    // The sign-in can have ended too.
    if (live.isOffline) void refreshServer()
    if (live.isStored) void this.forgetRescue()
    else if (live.isOffline) this.rescueTimer ??= setTimeout(() => void this.keepRescue(), rescueDelay)
  }

  private async keepRescue(): Promise<void> {
    this.rescueTimer = undefined
    const { live } = this
    if (!live || live.isStored || this.rescue?.scene === live.scene) return
    this.rescue = { id: this.rescue?.id ?? crypto.randomUUID(), scene: live.scene }
    await this.api.writeDraft(this.rescue.id, encodeDrawing(live.scene)).catch(this.report)
  }

  private async forgetRescue(): Promise<void> {
    clearTimeout(this.rescueTimer)
    this.rescueTimer = undefined
    const { rescue } = this
    this.rescue = null
    if (rescue) await this.api.removeDraft(rescue.id, false).catch(this.report)
  }

  /** The drawing is gone for this person. What they hadn't sent yet becomes a drawing of their own. */
  private async endShared(message: string): Promise<void> {
    const { live } = this
    if (!live) return
    if (!live.hasUnsent) {
      this.show(null, emptyScene)
      return this.set({ error: message })
    }
    const { scene } = live
    const draftId = this.rescue?.id ?? crypto.randomUUID()
    this.rescue = null
    await this.api.writeDraft(draftId, encodeDrawing(scene)).catch(this.report)
    this.show({ draftId }, scene)
    this.set({ error: `${message} Your latest changes couldn't be sent, so this is now a draft on this computer.` })
  }

  /** Puts a copy on the server and opens that. Returns why it couldn't, if so. */
  async upload(name: string, folder: string | null, accepted: readonly string[]): Promise<string | null> {
    if (!(await this.leave())) return "Your latest changes couldn't be saved on this computer first."
    const { location } = this.state
    const problem = await this.send(name, folder, accepted, this.editor.getState().scene)
    // A browser only keeps what isn't on the server.
    if (!problem && this.api.isWebsite && location && 'draftId' in location) await this.api.removeDraft(location.draftId, false)
    return problem
  }

  private async send(name: string, folder: string | null, accepted: readonly string[], scene: Scene): Promise<string | null> {
    // Checked before anything is sent.
    const refusal = refusalIn(scene, accepted)
    if (refusal) return refusal
    const answer = await this.api.server.createDrawing(name, encodeDrawing(scene), folder)
    return answer.ok ? this.openShared(answer.value.id) : answer.message
  }

  /** On the website, where a drawing is on the server from the start. */
  private async createOnServer(name: string, scene: Scene): Promise<void> {
    const server = getServer()
    if (server.status !== 'signed-in') return this.set({ error: 'Sign in first.' })
    const problem = await this.send(name, null, server.accepted, scene)
    if (problem) this.set({ error: problem })
  }

  /** Null if it can't be read, which the user is told. */
  private read(data: Uint8Array): Scene | null {
    try {
      return decodeDrawing(data)
    } catch (error) {
      if (!(error instanceof UnreadableFileError)) throw error
      this.set({ error: error.message })
      return null
    }
  }

  private show(location: Location | null, scene: Scene, live: LiveDrawing | null = null): void {
    clearTimeout(this.timer)
    this.closeLive(live)
    this.savedScene = scene
    this.lastSeen = scene
    this.namedFor = markOf(scene)
    this.set({ location, status: 'saved', error: null, live, comments: live && new Comments(live.info.id, this.api.server) })
    if (live) this.editor.load(live.scene, this.limitsOf(live), live)
    else this.editor.load(scene)
  }

  private closeLive(next: LiveDrawing | null = null): void {
    this.live?.close()
    this.opening = next
    // Whatever it was for is stored elsewhere by now.
    void this.forgetRescue()
  }

  /** Whether nothing would be lost if the app stopped now. */
  get isSafe(): boolean {
    return this.live ? this.live.isStored : !this.hasChanges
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
