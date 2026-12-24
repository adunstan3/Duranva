import { createElement } from '../scene/defaults'
import { boundsIntersect, boundsOf, centreOf, rotatePoint, unionBounds, type Bounds, type Point } from '../scene/geometry'
import {
  applyOperations,
  elementsInOrder,
  emptyScene,
  isShape,
  pageFormats,
  type PageFormat,
  type Attachment,
  type ElementId,
  type ElementKind,
  type ElementPatch,
  type Operation,
  type Scene,
  type SceneElement,
  type ShapeKind
} from '../scene/model'
import {
  ancestorsOf,
  arrangeOperations,
  behindOperations,
  drawablesIn,
  groupOperations,
  isHidden,
  isLocked,
  moveInTreeOperations,
  movablesIn,
  newSectionIndex,
  rehomeOperations,
  outermost,
  removeOperations,
  restructure,
  ungroupOperations,
  visibleElements,
  withDescendants,
  type Arrangement,
  type DropPosition
} from '../scene/tree'
import { createMaster, pagesIn } from '../scene/masters'
import { sceneOf, type Version } from '../scene/versions'
import type { TypesetEquation } from '../equations/typeset'
import { mergeText } from '../live/mergeText'
import { LocalHistory, type History, type HistoryEntry } from './history'
import { getPreferences } from './preferences'
import { isOnline } from './connection'
import { highestOf, isAccepted, isHigher, isSensitive, markingAdded, sectionsAbove, versionsAbove } from '../scene/marking'
import { defaultSettings, type LayerSet, type Marking, type Settings } from '../scene/settings'
import { sceneFromElements } from '../scene/validate'
import { completePatch } from '../text/layout'
import { symbolArt, symbolName } from '../library/library'
import { presets, type Preset } from '../library/presets'
import { cameraBetween, fitBounds, focusOn, maximumZoom, toCanvas, toScreen, zoomAt, type Camera, type Size } from './camera'
import { flipPatch, type Axis } from '../images/flip'
import { alignPatches, distributePatches, unitsIn, type Alignment, type Direction } from './align'
import { matchStyle } from './copiedStyle'
import { changeCells, tableHeight, writeInto, type CellPlace, type Cells } from '../text/table'
import { tidyPatches } from './tidy'
import { countMatches, replaceMatches, type FindOptions } from './find'
import { findMarks } from './findMarks'
import { buildLegend, legendName } from './legend'
import type { Connection } from '../arrows/connect'
import { limitMove, settleOperations } from './bump'
import { completePatches, solveArrow } from '../arrows/solve'
import { movePatches, rotatePatches, type Patches } from './transform'

/** How big the letters of a new equation are. */
const equationSize = 32

export type Tool = 'select' | 'hand' | 'line' | 'pen' | 'highlighter' | Exclude<ElementKind, 'group' | 'image' | 'symbol' | 'freeform'>

export type Dialog = 'agents' | 'export' | 'cutout' | 'marking' | 'marking-change' | 'online' | 'paste' | 'refused' | 'share' | 'save-item' | 'present' | 'save-template' | 'versions' | 'search' | 'find' | 'equation' | 'shortcuts' | 'feedback' | 'spelling'

export interface NewImage {
  readonly asset: string
  readonly name: string
  readonly width: number
  readonly height: number
}

/** One match: the element it's in, and its number among the matches there. */
export interface FoundMatch {
  readonly id: ElementId
  readonly index: number
}

export interface FindState extends FindOptions {
  readonly query: string
  /** The match that was gone to. */
  readonly current: FoundMatch | null
}

export interface EditorState {
  readonly scene: Scene
  readonly selection: readonly ElementId[]
  /** Goes up each time something is selected, even if it already was. Changes to the drawing leave it alone. */
  readonly timesSelected: number
  readonly tool: Tool
  readonly camera: Camera
  /** The size of the canvas on screen. */
  readonly view: Size
  /** Changes shown during a drag. They join the scene and history only when committed. */
  readonly preview: Patches
  /** The element whose text is being typed. A new text box joins the scene once it has text. */
  readonly editing: { readonly element: SceneElement; readonly isNew: boolean; /** In a table. */ readonly cell?: CellPlace } | null
  /** The table cell that was right-clicked. */
  readonly pointedCell: (CellPlace & { readonly id: ElementId }) | null
  /** The image being cropped. */
  readonly cropping: ElementId | null
  /** The section that fills the view, and what was in view before. Moving the view ends it. */
  readonly focused: { readonly id: ElementId; readonly before: Camera } | null
  readonly dialog: Dialog | null
  /** What's being looked for, which the canvas marks. */
  readonly find: FindState | null
  /** The classification being chosen, and the section it's for. Without a section it's for the drawing. */
  readonly markingRequest: { readonly section: ElementId | null; readonly marking: Marking | null } | null
  /** A change that waits until the user has read the warning about being online. */
  readonly heldChange: HeldChange | null
  /** What was copied from something with a higher classification, until the user has chosen what to do. */
  readonly heldPaste: HeldPaste | null
  readonly limits: Limits
  /** Someone tried to change a drawing that's only for looking at, and hasn't closed the message yet. */
  readonly isEditBlocked: boolean
  /** The classification that a change was refused for. */
  readonly refused: Marking | null
  readonly canUndo: boolean
  readonly canRedo: boolean
}

/** What can be done with a shared drawing. */
export interface Limits {
  /** Only for looking at. */
  readonly isReadOnly: boolean
  /** The classifications it can have, in capitals. Null if that's up to the user. */
  readonly accepted: readonly string[] | null
}

const noLimits: Limits = { isReadOnly: false, accepted: null }

interface HeldChange {
  readonly marking: Marking
  readonly scene: Scene
  readonly entry: HistoryEntry
  readonly selection: readonly ElementId[]
}

interface HeldPaste {
  readonly elements: readonly SceneElement[]
  readonly offset: Point
  /** What it was marked where it was copied. */
  readonly marking: Marking
  /** Whether it has a section that is higher by itself, so the drawing can't stay as it is. */
  readonly mustRaise: boolean
}

/** The longest side of a newly added symbol. */
const symbolSize = 96

/** How long moving to a section takes, in milliseconds. */
const glideTime = 350

/** The space left between pages. */
const pageGap = 80

/** Of the titles above sections, on screen. */
export const titleHeight = 20
export const titleLetterWidth = 7.5

const defaultCamera: Camera = { x: 0, y: 0, zoom: 1 }

/** Holds the open document and everything the interface needs to show it. */
export class Editor {
  private state: EditorState = {
    scene: emptyScene,
    selection: [],
    timesSelected: 0,
    tool: 'select',
    camera: defaultCamera,
    view: { width: 0, height: 0 },
    preview: {},
    editing: null,
    pointedCell: null,
    cropping: null,
    focused: null,
    dialog: null,
    find: null,
    markingRequest: null,
    heldChange: null,
    heldPaste: null,
    limits: noLimits,
    isEditBlocked: false,
    refused: null,
    canUndo: false,
    canRedo: false
  }
  private history: History = new LocalHistory()
  /** How the element that's being typed in was at the start. */
  private editedFrom: SceneElement | null = null
  private copiedStyle: SceneElement | null = null
  /** The step of a move to or from a section that comes next. */
  private glideFrame: number | null = null
  private readonly listeners = new Set<() => void>()

  readonly getState = (): EditorState => this.state

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(changes: Partial<EditorState>, isGliding = false): void {
    if (changes.camera && !isGliding) {
      this.stopGliding()
      // Wherever the view goes, that's no longer this section.
      changes = { focused: null, ...changes }
    }
    this.state = {
      ...this.state,
      ...changes,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo
    }
    // Whatever asks for it, a drawing that's only for looking at doesn't change.
    if (this.state.limits.isReadOnly) {
      const { tool, dialog, selection, scene, preview, editing, cropping } = this.state
      const isTrying = !!editing || !!cropping || Object.keys(preview).length > 0 || !['hand', 'select'].includes(tool)
      this.state = {
        ...this.state,
        isEditBlocked: this.state.isEditBlocked || isTrying,
        preview: {},
        editing: null,
        cropping: null,
        tool: tool === 'hand' ? 'hand' : 'select',
        dialog: dialog === 'equation' ? null : dialog,
        selection: selection.every((id) => scene.elements[id]) ? selection : []
      }
    }
    const { focused } = this.state
    if (focused && !this.state.scene.elements[focused.id]) this.state = { ...this.state, focused: null }
    // Cropping ends as soon as anything else is picked.
    const { cropping, selection, scene, tool } = this.state
    if (cropping && (selection.length !== 1 || selection[0] !== cropping || !scene.elements[cropping] || tool !== 'select')) {
      this.state = { ...this.state, cropping: null }
    }
    for (const listener of this.listeners) listener()
  }

  // Document

  /** Replaces the drawing and forgets the history of the previous one. */
  load(scene: Scene, limits = noLimits, history: History = new LocalHistory()): void {
    this.history = history
    this.set({ scene, limits, isEditBlocked: false, selection: [], tool: 'select', preview: {}, editing: null, dialog: null })
    this.zoomToFit()
  }

  /** Shows what others have changed, without getting in the way of what the user is doing. */
  receive(scene: Scene): void {
    const { preview, selection, pointedCell } = this.state
    if (scene === this.state.scene) return
    const isThere = (id: ElementId) => !!scene.elements[id]
    this.set({
      scene,
      preview: Object.fromEntries(Object.entries(preview).filter(([id]) => isThere(id))),
      selection: selection.every(isThere) ? selection : selection.filter(isThere),
      pointedCell: pointedCell && isThere(pointedCell.id) ? pointedCell : null
    })
  }

  setLimits(limits: Limits): void {
    this.set({ limits, ...(limits.isReadOnly ? {} : { isEditBlocked: false }) })
  }

  closeBlockedMessage(): void {
    this.set({ isEditBlocked: false })
  }

  /**
   * Makes one undoable change, however many operations it contains. Anything in `placed` then joins
   * the section it lies on. Sections never end up on top of each other. Returns false if the change
   * waits for the user, because it brings in a sensitive classification while online, or if a shared
   * drawing doesn't allow it.
   */
  commit(operations: readonly Operation[], selection = this.state.selection, placed: readonly ElementId[] = [], isWarned = false): boolean {
    if (operations.length === 0) {
      this.set({ preview: {}, selection })
      return true
    }
    const { limits } = this.state
    if (limits.isReadOnly) {
      this.set({ preview: {}, isEditBlocked: true })
      return false
    }
    operations = [...operations, ...this.raiseForAdded(operations)]
    const before = this.state.scene
    // A whole drawing that is brought back stays as it was.
    const isReplaced = operations.some(({ type }) => type === 'replace')
    const steps: ((scene: Scene) => readonly Operation[])[] = [
      () => operations,
      (scene) => (isReplaced ? [] : settleOperations(before, scene)),
      (scene) => rehomeOperations(scene, placed),
      (scene) => restructure(scene)
    ]
    let scene = before
    const [undo, redo]: [Operation[], Operation[]] = [[], []]
    for (const step of steps) {
      const next = step(scene)
      const applied = applyOperations(scene, next)
      scene = applied.scene
      undo.unshift(...applied.inverses)
      redo.push(...next)
    }
    const { accepted } = limits
    const refused = accepted && markingAdded(before, scene, (added) => !isAccepted(added, accepted))
    if (refused) {
      this.set({ preview: {}, dialog: 'refused', markingRequest: null, heldChange: null, find: null, refused })
      return false
    }
    const marking = isOnline() && !isWarned ? markingAdded(before, scene, isSensitive) : null
    if (marking) {
      this.set({ preview: {}, dialog: 'online', markingRequest: null, find: null, heldChange: { marking, scene, entry: { undo, redo }, selection } })
      return false
    }
    this.apply(scene, { undo, redo }, selection)
    return true
  }

  private apply(scene: Scene, entry: HistoryEntry, selection: readonly ElementId[]): void {
    this.history.record(this.state.scene, scene, entry)
    this.set({ scene, preview: {}, selection: selection.filter((id) => scene.elements[id]) })
  }

  /** Goes ahead with the change that was waiting. */
  commitHeld(): void {
    const { heldChange } = this.state
    this.openDialog(null)
    if (!heldChange) return
    this.apply(heldChange.scene, heldChange.entry, heldChange.selection)
    // An older version can be anywhere.
    if (heldChange.entry.redo.some(({ type }) => type === 'replace')) this.zoomToFit()
  }

  changeSettings(patch: Partial<Settings>): void {
    this.commit([{ type: 'settings', patch }])
  }

  /** A pasted section can be higher than the drawing it lands in. */
  private raiseForAdded(operations: readonly Operation[]): Operation[] {
    // Unless the change itself says what the drawing becomes.
    const before = operations.reduce((marking, operation) => (operation.type === 'settings' && operation.patch.marking) || marking, this.state.scene.settings.marking)
    const highest = operations.reduce((top, operation) => {
      const added = operation.type === 'add' && operation.element.kind === 'section' ? operation.element.marking : null
      return added && isHigher(added, top, getPreferences().classifications) ? added : top
    }, before)
    return highest && highest !== before ? [{ type: 'settings', patch: { marking: highest } }] : []
  }

  /** Offers every classification, also ones that aren't in the menu, for a section or for the drawing. */
  openMarking(section: ElementId | null): void {
    this.set({ dialog: 'marking', markingRequest: { section, marking: null } })
  }

  /** Makes a section show the classification of the drawing, whatever that becomes. */
  matchMarking(section: ElementId): void {
    this.commit([{ type: 'update', id: section, patch: { marking: null } }])
  }

  /**
   * Changes the classification of a section or, without one, of the drawing. Asks first if the two
   * wouldn't agree, or if saved versions have to go because they're higher.
   */
  chooseMarking(marking: Marking, section: ElementId | null): void {
    const { scene } = this.state
    const { classifications } = getPreferences()
    const disagrees = section ? isHigher(marking, scene.settings.marking, classifications) : sectionsAbove(scene, marking, classifications).length > 0 || versionsAbove(scene.settings.versions, marking, classifications).length > 0
    if (disagrees) this.set({ dialog: 'marking-change', markingRequest: { section, marking } })
    else if (section) this.commit([{ type: 'update', id: section, patch: { marking } }])
    else this.changeSettings({ marking })
  }

  /** After the order of classifications has changed, offers to raise a drawing that has become lower than a section. */
  checkMarkings(): boolean {
    const { scene } = this.state
    const { classifications } = getPreferences()
    const above = scene.settings.marking ? sectionsAbove(scene, scene.settings.marking, classifications) : []
    const highest = above.find((e) => !above.some((other) => isHigher(other.marking!, e.marking!, classifications)))
    if (highest) this.chooseMarking(highest.marking!, highest.id)
    return !!highest
  }

  /** Goes ahead with a section that raises the whole drawing. `isWarned` is whether the user has read that they're online. */
  confirmMarking(isWarned = false): void {
    const { section, marking } = this.state.markingRequest ?? {}
    this.openDialog(null)
    if (section && marking) this.commit([{ type: 'settings', patch: { marking } }, { type: 'update', id: section, patch: { marking } }], this.state.selection, [], isWarned)
  }

  /** Goes ahead with lowering the drawing, without the saved versions that are higher. */
  confirmLowering(): void {
    const { markingRequest, scene } = this.state
    const marking = markingRequest?.marking
    this.openDialog(null)
    if (!marking || markingRequest.section) return
    const { versions } = scene.settings
    const above = versionsAbove(versions, marking, getPreferences().classifications)
    this.changeSettings({ marking, versions: versions.filter((version) => !above.includes(version)) })
  }

  undo(): void {
    this.replay(this.state.limits.isReadOnly ? null : this.history.undo(this.state.scene))
  }

  redo(): void {
    this.replay(this.state.limits.isReadOnly ? null : this.history.redo(this.state.scene))
  }

  private replay(scene: Scene | null): void {
    if (scene) this.set({ scene, preview: {}, selection: this.state.selection.filter((id) => scene.elements[id]) })
    // Whatever was left to undo can have been replaced by others.
    else this.set({})
  }

  /** Shows a change, with everything that follows from it, such as arrows staying attached. */
  setPreview(patches: Patches): void {
    this.set({ preview: completePatches(this.state.scene, patches) })
  }

  commitPreview(): void {
    const { preview, scene } = this.state
    const operations = Object.entries(preview)
      .filter(([id, patch]) => {
        const element = scene.elements[id]
        return element && Object.entries(patch).some(([key, value]) => element[key as keyof ElementPatch] !== value)
      })
      .map(([id, patch]) => ({ type: 'update' as const, id, patch }))
    this.commit(operations, this.state.selection, this.placedBy(preview))
  }

  /** Finds what may have entered or left a section. */
  private placedBy(preview: Patches): ElementId[] {
    const { scene } = this.state
    const moved = Object.keys(preview).filter((id) => {
      const [element, patch] = [scene.elements[id]!, preview[id]!]
      const isPlaced = (['x', 'y', 'width', 'height'] as const).some((k) => (patch[k] ?? element[k]) !== element[k])
      // Whatever is carried by a section stays in it.
      return isPlaced && !ancestorsOf(scene, id).some((a) => scene.elements[a]!.kind === 'section' && preview[a])
    })
    const isResized = (id: ElementId) => {
      const { kind, width, height } = scene.elements[id]!
      return kind === 'section' && ((preview[id]!.width ?? width) !== width || (preview[id]!.height ?? height) !== height)
    }
    const resized = moved.filter(isResized)
    if (resized.length === 0) return moved
    return [...moved, ...scene.order.filter((id) => [null, ...resized].includes(scene.elements[id]!.parent))]
  }

  addShape(kind: ElementKind, bounds: Bounds, style: ElementPatch = {}): void {
    const blank = { ...createElement(kind, bounds, this.nextName(kind)), ...style }
    const element = { ...blank, ...completePatch(blank, {}) }
    if (kind === 'section') this.insertSection(element)
    else this.insert(element)
  }

  /** Adds a page or slide to the right of the others, and shows it. */
  /** To the right of the last page, or of everything if there are no pages. */
  nextPagePosition(): Point {
    const elements = elementsInOrder(this.state.scene)
    const sections = elements.filter((e) => e.kind === 'section')
    const last = sections.sort((a, b) => a.x + a.width - b.x - b.width).at(-1)
    const used = last ?? unionBounds(elements.filter((e) => e.kind !== 'group').map(boundsOf))
    return used ? { x: Math.round(used.x + used.width + pageGap), y: Math.round(used.y) } : { x: 0, y: 0 }
  }

  /** Adds pages that are already in place, with their contents, as one step. */
  addPages(elements: readonly SceneElement[]): void {
    const { scene } = this.state
    const ready = elementsInOrder(sceneFromElements(elements))
    const pages = ready.filter((e) => e.kind === 'section')
    const start = scene.order.length
    const adds = ready.map((element, i): Operation => ({ type: 'add', element, index: start + i }))
    const added = applyOperations(scene, adds).scene
    this.commit([...adds, ...restructure(added)], pages.map((page) => page.id))
    this.showBounds(unionBounds(pages)!)
  }

  /** Adds a master to the left of the pages. Pages of the same size that have no master start using it. */
  addMaster(): void {
    const { scene } = this.state
    const pages = pagesIn(scene)
    const [first] = pages
    const page = first ?? { ...pageFormats.slide, format: 'slide' as const }
    const sections = unionBounds(elementsInOrder(scene).filter((e) => e.kind === 'section'))
    const at = sections
      ? { x: Math.round(sections.x - page.width - pageGap), y: Math.round(first?.y ?? sections.y) }
      : this.nextPagePosition()
    const elements = createMaster(this.nextName('master'), page, at).map((e) => ({ ...e, ...completePatch(e, {}) }))
    const [master] = elements
    const added = elements.map((element, i): Operation => ({ type: 'add', element, index: scene.order.length + i }))
    const users = pages.filter((e) => !e.master && e.width === page.width && e.height === page.height)
    const used = users.map((e): Operation => ({ type: 'update', id: e.id, patch: { master: master!.id } }))
    this.commit([...added, ...used], [master!.id])
    this.showBounds(unionBounds([master!, ...pages.slice(0, 1)]))
    this.setTool('select')
  }

  /** Changes whether a section is a master. */
  setMaster(id: ElementId, isMaster: boolean): void {
    this.commit([{ type: 'update', id, patch: { isMaster, master: null } }])
  }

  /** Moves a new page to the right until it's clear of everything on the canvas. */
  private clearOfOthers(page: Bounds): Point {
    const others = elementsInOrder(this.state.scene).filter((e) => e.kind !== 'group').map(boundsOf)
    const margin = pageGap / 2
    let { x } = page
    for (;;) {
      const around = { x: x - margin, y: page.y - margin, width: page.width + margin * 2, height: page.height + margin * 2 }
      const covered = unionBounds(others.filter((other) => boundsIntersect(around, other)))
      if (!covered) return { x, y: page.y }
      x = Math.round(covered.x + covered.width + pageGap)
    }
  }

  addPage(format: PageFormat): void {
    const { scene } = this.state
    const { width, height } = pageFormats[format]
    const centre = toCanvas(this.state.camera, this.viewCentre())
    const usual = elementsInOrder(scene).some((e) => e.kind === 'section')
      ? this.nextPagePosition()
      : { x: Math.round(centre.x - width / 2), y: Math.round(centre.y - height / 2) }
    const position = this.clearOfOthers({ ...usual, width, height })
    // New pages match the others.
    const master = pagesIn(scene).findLast((e) => e.width === width && e.height === height)?.master ?? null
    const page = { ...createElement('section', { ...position, width, height }, this.nextName('section')), format, master }
    this.insertSection(page)
    this.showBounds(this.state.scene.elements[page.id] ?? null)
  }

  /** A new section goes behind loose shapes, and takes in the ones it covers. */
  private insertSection(section: SceneElement): void {
    const { scene } = this.state
    const loose = scene.order.filter((id) => scene.elements[id]!.parent === null)
    this.commit([{ type: 'add', element: section, index: newSectionIndex(scene) }], [section.id], loose)
    this.set({ tool: 'select' })
  }

  /** Adds a stroke of the pen without selecting it, so that drawing can go on. */
  addStroke(stroke: SceneElement, label: string): void {
    this.insert({ ...stroke, name: this.nextName(label) })
    this.select([])
  }

  addArrow(arrow: SceneElement): void {
    const { scene } = this.state
    this.insert({ ...arrow, name: this.nextName('arrow'), ...solveArrow(arrow, (id) => scene.elements[id]) })
  }

  /** Adds a connected copy of a shape, or an arrow to another one, as one step. */
  addConnection({ copy, arrow }: Connection): void {
    const label = copy && (/^(.+) \d+$/.exec(copy.name)?.[1] ?? copy.name)
    const named = { ...arrow, name: this.nextName('arrow') }
    this.insert(...(copy ? [{ ...copy, parent: null, name: this.nextName(label!) }] : []), named)
    this.select([copy?.id ?? arrow.id])
  }

  /** Adds pictures side by side around a point, scaled down if they'd overflow the view. */
  addImages(images: readonly NewImage[], centre: Point = toCanvas(this.state.camera, this.viewCentre())): void {
    const { zoom } = this.state.camera
    const gap = 20
    const total = images.reduce((sum, image) => sum + image.width, 0)
    const tallest = Math.max(...images.map((image) => image.height))
    const scale = Math.min(1, (this.state.view.width * 0.7) / zoom / total, (this.state.view.height * 0.7) / zoom / tallest)
    let x = centre.x - (total * scale + gap * (images.length - 1)) / 2
    const added: SceneElement[] = []
    for (const { asset, name, width, height } of images) {
      const bounds = { x, y: centre.y - (height * scale) / 2, width: width * scale, height: height * scale }
      added.push({ ...createElement('image', bounds, name || this.nextName('image', added)), asset })
      x += bounds.width + gap
    }
    this.insert(...added)
  }

  /** Adds a library symbol, in the middle of the view unless it was dropped somewhere. */
  addSymbol(symbol: string, centre: Point = toCanvas(this.state.camera, this.viewCentre())): void {
    const preset = presets[symbol]
    if (preset) return this.addPreset(preset, symbolName(symbol), centre)
    const art = symbolArt(symbol)
    if (!art) return
    const [, , artWidth, artHeight] = art.viewBox
    const scale = symbolSize / Math.max(artWidth, artHeight)
    const [width, height] = [artWidth * scale, artHeight * scale]
    const bounds = { x: centre.x - width / 2, y: centre.y - height / 2, width, height }
    this.insert({ ...createElement('symbol', bounds, this.nextName(symbolName(symbol))), symbol })
    this.setTool('select')
  }

  private addPreset({ kind, width, height, patch }: Preset, label: string, centre: Point): void {
    const bounds = { x: centre.x - width / 2, y: centre.y - height / 2, width, height }
    const created = { ...createElement(kind, bounds, this.nextName(label)), ...patch }
    const element = kind === 'arrow' ? { ...created, ...solveArrow(created, () => undefined) } : created
    this.insert(element)
    if (kind === 'coverage') this.amend((scene) => behindOperations(scene, element.id))
    this.setTool('select')
  }

  /** Adds to the latest step, so that undoing it takes everything back at once. */
  private amend(more: (scene: Scene) => Operation[]): void {
    // There's nothing to add to.
    if (this.state.limits.isReadOnly || !this.history.canUndo) return
    const before = this.state.scene
    const operations = more(before)
    const { scene, inverses } = applyOperations(before, operations)
    this.history.amend(before, scene, { undo: inverses, redo: operations })
    this.set({ scene })
  }

  private insert(...elements: readonly SceneElement[]): void {
    if (elements.length === 0) return
    const start = this.state.scene.order.length
    this.commit(
      elements.map((element, i) => ({ type: 'add', element, index: start + i })),
      elements.map((e) => e.id),
      elements.map((e) => e.id)
    )
  }

  /** A name that isn't taken, such as Rectangle 3. */
  nextName(kind: string, others: readonly SceneElement[] = []): string {
    const label = kind.charAt(0).toUpperCase() + kind.slice(1)
    const numbers = [...elementsInOrder(this.state.scene), ...others]
      .filter((e) => e.name.startsWith(`${label} `))
      .map((e) => Number(e.name.slice(label.length + 1)))
      .filter(Number.isInteger)
    return `${label} ${Math.max(0, ...numbers) + 1}`
  }

  /** Makes a change that depends on each selected element, as one step. */
  changeSelection(change: (element: SceneElement) => ElementPatch): void {
    if (this.state.editing) return this.changeEditing(change(this.state.editing.element))
    this.setPreview(Object.fromEntries(this.selectedElements().map((e) => [e.id, change(e)])))
    this.commitPreview()
  }

  /** Remembers how the front selected element looks. */
  copyStyle(): void {
    this.copiedStyle = this.selectedElements().at(-1) ?? this.copiedStyle
  }

  get hasCopiedStyle(): boolean {
    return this.copiedStyle !== null
  }

  pasteStyle(): void {
    const source = this.copiedStyle
    if (source) this.changeSelection((element) => matchStyle(source, element))
  }

  /** Changes how the selection looks. A preview is shown but isn't recorded. */
  styleSelection(patch: ElementPatch, previewOnly = false): void {
    if (this.state.editing) return this.changeEditing(patch)
    this.setPreview(Object.fromEntries(this.selectedElements().map((e) => [e.id, patch])))
    if (!previewOnly) this.commitPreview()
  }

  /** Turns the selected shapes into another kind, keeping their place, look, words and arrows. */
  changeShape(kind: ShapeKind): void {
    const renamed: SceneElement[] = []
    const patches = this.selectedElements()
      .filter((e) => isShape(e) && e.kind !== kind)
      .map((e): [ElementId, ElementPatch] => {
        // A name that came with the old shape would be wrong. One the user chose stays.
        const hasUsualName = new RegExp(`^${e.kind} \\d+$`, 'i').test(e.name)
        const name = hasUsualName ? this.nextName(kind, renamed) : e.name
        renamed.push({ ...e, name })
        return [e.id, { kind, name }]
      })
    this.setPreview(Object.fromEntries(patches))
    this.commitPreview()
  }

  /** Replaces words in the given elements as one step, and says how many were replaced or skipped. */
  /** Replaces every match, or `only` the one with that number in each element. */
  replaceText(ids: readonly ElementId[], query: string, replacement: string, options: FindOptions, only?: number): { replaced: number; locked: number } {
    const { scene } = this.state
    const count = (some: readonly ElementId[]) =>
      some.reduce((total, id) => total + (only === undefined ? countMatches(scene.elements[id]!, query, options) : 1), 0)
    const free = ids.filter((id) => !isLocked(scene, id))
    this.setPreview(Object.fromEntries(free.map((id) => [id, replaceMatches(scene.elements[id]!, query, replacement, options, only)])))
    this.commitPreview()
    return { replaced: count(free), locked: count(ids) - count(free) }
  }

  // Text

  startEditing(id: ElementId, cell: CellPlace = { row: 0, column: 0 }): void {
    const { scene } = this.state
    const element = scene.elements[id]
    if (!element || element.kind === 'group' || element.kind === 'section' || isLocked(scene, id)) return
    this.editedFrom = element
    if (element.equation) return this.set({ dialog: 'equation', selection: [id], tool: 'select' })
    if (element.kind === 'table') return this.set({ editing: { element, isNew: false, cell }, selection: [id], tool: 'select' })
    // Pictures have no text, so opening one crops it.
    if (element.kind === 'image') this.set({ cropping: id, selection: [id], tool: 'select' })
    else this.set({ editing: { element, isNew: false }, selection: [id], tool: 'select' })
  }

  changeTable(id: ElementId, cells: Cells, hasHeader: boolean): void {
    const table = this.state.scene.elements[id]
    if (!table) return
    this.setPreview({ [id]: changeCells(table, cells, hasHeader) })
    this.commitPreview()
  }

  /** Moves to another cell of the table being typed in. */
  editCell(cell: CellPlace): void {
    const { editing } = this.state
    if (editing?.cell) this.set({ editing: { ...editing, cell } })
  }

  /** Fills in cells of the table being typed in. */
  writeCells(place: CellPlace, block: Cells): void {
    const table = this.state.editing?.element
    if (table) this.changeEditing(changeCells(table, writeInto(table.cells, place, block)))
  }

  pointAtCell(id: ElementId, cell: CellPlace | null): void {
    this.set({ pointedCell: cell && { id, ...cell } })
  }

  /** Opens the window for a new equation. */
  startEquation(): void {
    this.finishEditing()
    this.set({ dialog: 'equation', selection: [], tool: 'select' })
  }

  /** Adds an equation, or changes one without changing the size of its letters. */
  setEquation(id: ElementId | null, equation: string, drawing: TypesetEquation, before: TypesetEquation | null): void {
    const { outline } = drawing
    const old = id ? this.state.scene.elements[id] : null
    const letters = { x: old && before ? old.width / before.width : equationSize, y: old && before ? old.height / before.height : equationSize }
    const [width, height] = [drawing.width * letters.x, drawing.height * letters.y]
    const centre = old ? centreOf(old) : toCanvas(this.state.camera, this.viewCentre())
    const patch = { equation, outline, width, height, x: centre.x - width / 2, y: centre.y - height / 2 }
    if (old) {
      this.setPreview({ [old.id]: patch })
      this.commitPreview()
    } else {
      this.insert({ ...createElement('freeform', patch, this.nextName('equation')), ...patch, fill: '#000000', strokeWidth: 0 })
      this.setTool('select')
    }
  }

  addTable(cells: Cells): void {
    const { x, y } = toCanvas(this.state.camera, this.viewCentre())
    const width = Math.min(1000, Math.max(200, cells[0]!.length * 140))
    const blank = { ...createElement('table', { x: 0, y: 0, width, height: 0 }, this.nextName('table')), cells }
    const height = tableHeight(blank)
    this.insert({ ...blank, x: Math.round(x - width / 2), y: Math.round(y - height / 2), height })
    this.setTool('select')
  }

  /** Shows another picture in place of one, such as the same without its background. */
  replaceImage(id: ElementId, asset: string, uncut: string | null): void {
    this.setPreview({ [id]: { asset, uncut } })
    this.commitPreview()
  }

  /** Mirrors the selected images, each in its own place. */
  flipImages(axis: Axis): void {
    const images = this.selectedElements().filter((e) => e.kind === 'image')
    this.commit(images.map((image): Operation => ({ type: 'update', id: image.id, patch: flipPatch(image, axis) })))
  }

  stopCropping(): void {
    this.set({ cropping: null })
  }

  startNewText(position: Point, width: number): void {
    const element = createElement('text', { ...position, width, height: 0 }, this.nextName('text'))
    const sized = { ...element, ...completePatch(element, {}) }
    this.set({ editing: { element: sized, isNew: true }, selection: [], tool: 'select' })
  }

  setEditingText(text: string): void {
    const cell = this.state.editing?.cell
    if (cell) return this.writeCells(cell, [[text]])
    this.changeEditing({ text })
  }

  /** Changes what's being typed in. It becomes one step with the typing, once that's finished. */
  private changeEditing(patch: ElementPatch): void {
    const { editing, scene } = this.state
    if (!editing) return
    const { element, isNew } = editing
    const current = { ...scene, elements: { ...scene.elements, [element.id]: element } }
    const complete = isNew ? completePatch(element, patch) : completePatches(current, { [element.id]: patch })[element.id]
    this.set({ editing: { ...editing, element: { ...element, ...complete } } })
  }

  finishEditing(): void {
    const { editing, scene } = this.state
    if (!editing) return
    this.set({ editing: null })
    const { element, isNew } = editing
    const isEmptyBox = element.kind === 'text' && element.text.trim() === ''
    if (isNew) {
      if (!isEmptyBox) this.insert(element)
      return
    }
    const now = scene.elements[element.id]
    // Someone else can have deleted it.
    if (!now) return
    // They can have changed it too, which stays. So does what they typed.
    const from = this.editedFrom?.id === element.id ? this.editedFrom : now
    const text = mergeText(from.text, element.text, now.text)
    if (isEmptyBox && text.trim() === '') return void this.commit(removeOperations(scene, [element.id]), [])
    const changes = Object.fromEntries(Object.entries(element).filter(([key, value]) => from[key as keyof SceneElement] !== value)) as ElementPatch
    if (Object.keys(changes).length === 0) return
    this.setPreview({ [element.id]: { ...changes, ...(changes.text === undefined ? {} : { text }) } })
    this.commitPreview()
  }

  deleteSelection(): void {
    this.commit(removeOperations(this.state.scene, this.editableSelection()), [])
  }

  // Groups and layers

  groupSelection(): void {
    const { scene } = this.state
    const ids = outermost(scene, this.editableSelection())
    if (ids.length < 2 || ids.some((id) => scene.elements[id]!.kind === 'section')) return
    const group = createElement('group', { x: 0, y: 0, width: 0, height: 0 }, this.nextName('group'))
    this.commit(groupOperations(scene, ids, group), [group.id])
  }

  ungroupSelection(): void {
    const { scene } = this.state
    const groups = outermost(scene, this.editableSelection()).filter((id) => scene.elements[id]!.kind === 'group')
    if (groups.length === 0) return
    const contents = scene.order.filter((id) => groups.includes(scene.elements[id]!.parent ?? ''))
    this.commit(ungroupOperations(scene, groups), contents)
  }

  arrangeSelection(arrangement: Arrangement): void {
    this.commit(arrangeOperations(this.state.scene, this.editableSelection(), arrangement))
  }

  moveInTree(ids: readonly ElementId[], target: ElementId, position: DropPosition): void {
    this.commit(moveInTreeOperations(this.state.scene, ids, target, position))
  }

  rename(id: ElementId, name: string): void {
    const trimmed = name.trim()
    if (trimmed && trimmed !== this.state.scene.elements[id]?.name) {
      this.commit([{ type: 'update', id, patch: { name: trimmed } }])
    }
  }

  /** Locks or hides everything given, or reverses that if it already applies to all of them. */
  toggleFlag(flag: 'locked' | 'hidden', ids: readonly ElementId[] = this.state.selection): void {
    const { scene } = this.state
    const value = !ids.every((id) => scene.elements[id]?.[flag])
    this.commit(ids.map((id) => ({ type: 'update', id, patch: { [flag]: value } })))
  }

  // Versions

  /** Keeps a copy of the drawing as it is now. */
  saveVersion(name: string): void {
    this.changeSettings({ versions: [...this.state.scene.settings.versions, this.versionNow(name)] })
  }

  private versionNow(name: string): Version {
    const { scene } = this.state
    return { id: crypto.randomUUID(), name, time: Date.now(), elements: elementsInOrder(scene), settings: { ...scene.settings, versions: [] } }
  }

  /** Goes back to a version, after keeping one of how things are now. Returns false if that waits for the user. */
  restoreVersion(id: string): boolean {
    const { versions } = this.state.scene.settings
    const version = versions.find((each) => each.id === id)
    if (!version) return false
    const old = sceneOf(version)
    // How it is now is kept inside the file, so that can't become lower without asking.
    const { marking } = this.state.scene.settings
    const isLower = marking && old.settings.marking && isHigher(marking, old.settings.marking, getPreferences().classifications)
    const wanted = isLower ? { ...old, settings: { ...old.settings, marking } } : old
    return this.goBackTo(wanted, [...versions, this.versionNow(`Before going back to ${version.name}`)])
  }

  /** Makes the drawing like an earlier one. Returns false if that waits for the user. */
  goBackTo(wanted: Scene, versions: readonly Version[] = []): boolean {
    const { marking } = this.state.scene.settings
    const isDone = this.commit([{ type: 'replace', scene: { ...wanted, settings: { ...wanted.settings, marking: wanted.settings.marking ?? marking, versions } } }], [])
    if (isDone) this.zoomToFit()
    return isDone
  }

  removeVersion(id: string): void {
    this.changeSettings({ versions: this.state.scene.settings.versions.filter((version) => version.id !== id) })
  }

  // Layer sets

  /** Starts a set with whatever is selected. */
  addLayerSet(): void {
    const { scene, selection } = this.state
    const { layerSets } = scene.settings
    let number = layerSets.length + 1
    while (layerSets.some((set) => set.name === `Set ${number}`)) number++
    const id = crypto.randomUUID()
    this.commit([
      { type: 'settings', patch: { layerSets: [...layerSets, { id, name: `Set ${number}`, hidden: false }] } },
      ...selection.map((element): Operation => ({ type: 'update', id: element, patch: { layerSet: id } }))
    ])
  }

  changeLayerSet(id: string, patch: Partial<Omit<LayerSet, 'id'>>): void {
    const { layerSets } = this.state.scene.settings
    this.changeSettings({ layerSets: layerSets.map((set) => (set.id === id ? { ...set, ...patch } : set)) })
  }

  /** Removes a set but keeps its objects, which show again if the set was hidden. */
  removeLayerSet(id: string): void {
    const { scene } = this.state
    const members = scene.order.filter((element) => scene.elements[element]!.layerSet === id)
    this.commit([
      { type: 'settings', patch: { layerSets: scene.settings.layerSets.filter((set) => set.id !== id) } },
      ...members.map((element): Operation => ({ type: 'update', id: element, patch: { layerSet: null } }))
    ])
  }

  putInLayerSet(id: string | null): void {
    this.commit(this.state.selection.map((element) => ({ type: 'update', id: element, patch: { layerSet: id } })))
  }

  selectLayerSet(id: string): void {
    const { scene } = this.state
    this.set({ selection: outermost(scene, scene.order.filter((e) => scene.elements[e]!.layerSet === id)), tool: 'select' })
  }

  // Copies

  /** The selection with its contents, ready for the clipboard. */
  copySelection(): SceneElement[] {
    const { scene, selection } = this.state
    return withDescendants(scene, selection).map((id) => scene.elements[id]!)
  }

  /** The highest classification in the selection, which goes along with a copy. */
  copiedMarking(): Marking | null {
    const { scene, selection } = this.state
    return highestOf(scene, withDescendants(scene, selection), getPreferences().classifications)
  }

  duplicateSelection(): void {
    const elements = this.copySelection()
    const sections = unionBounds(elements.filter((e) => e.kind === 'section'))
    // A copied page goes beside the original, not on top of it.
    this.insertCopies(elements, sections ? { x: sections.width + pageGap, y: 0 } : { x: 20, y: 20 }, true)
  }

  /** Adds a text box holding plain text from another program. */
  addText(text: string): void {
    const centre = toCanvas(this.state.camera, this.viewCentre())
    const width = 320
    const box = createElement('text', { x: centre.x - width / 2, y: centre.y, width, height: 0 }, this.nextName('text'))
    this.insert({ ...box, ...completePatch(box, { text }) })
  }

  /**
   * Pastes what was copied somewhere with this classification. Asks first if the drawing's own is lower.
   * A shared drawing doesn't take anything from above what its server accepts.
   */
  paste(elements: readonly SceneElement[], offset: Point, marking: Marking | null = null): void {
    const { scene, limits } = this.state
    if (elements.length === 0) return
    if (limits.isReadOnly) return this.set({ isEditBlocked: true })
    if (marking && limits.accepted && !isAccepted(marking, limits.accepted)) {
      this.openDialog('refused')
      this.set({ refused: marking })
      return
    }
    const { classifications } = getPreferences()
    // Older drawings can be without one, which is no reason to ask about the lowest.
    const own = scene.settings.marking ?? defaultSettings.marking
    if (!marking || !isHigher(marking, own, classifications)) return this.place(elements, offset)
    const mustRaise = elements.some((e) => e.kind === 'section' && e.marking && isHigher(e.marking, own, classifications))
    this.openDialog('paste')
    this.set({ heldPaste: { elements, offset, marking, mustRaise } })
  }

  /** Goes ahead with the paste that was waiting, and raises the drawing along with it if that's what the user chose. */
  confirmPaste(raise: boolean, isWarned = false): void {
    const { heldPaste } = this.state
    this.openDialog(null)
    if (heldPaste) this.place(heldPaste.elements, heldPaste.offset, raise || heldPaste.mustRaise ? heldPaste.marking : null, isWarned)
  }

  /** Pastes with an offset, or in the middle of the view if that would be out of sight. */
  private place(elements: readonly SceneElement[], offset: Point, raiseTo: Marking | null = null, isWarned = false): void {
    const bounds = unionBounds(elements.filter((e) => e.kind !== 'group').map(boundsOf))
    if (!bounds) return
    const { camera } = this.state
    const view = { x: camera.x, y: camera.y, width: this.state.view.width / camera.zoom, height: this.state.view.height / camera.zoom }
    const isVisible = boundsIntersect(view, { ...bounds, x: bounds.x + offset.x, y: bounds.y + offset.y })
    const centred = {
      x: view.x + view.width / 2 - bounds.x - bounds.width / 2,
      y: view.y + view.height / 2 - bounds.y - bounds.height / 2
    }
    // What comes from another drawing can't use the layer sets and masters there.
    const { scene } = this.state
    const own = elements.map((e) => ({
      ...e,
      layerSet: scene.settings.layerSets.some(({ id }) => id === e.layerSet) ? e.layerSet : null,
      master: e.master && scene.elements[e.master] ? e.master : null
    }))
    this.insertCopies(own, isVisible ? offset : centred, false, raiseTo, isWarned)
  }

  /** Adds a key to what's on the page, or replaces the one that's there. Returns whether there was anything to explain. */
  addLegend(): boolean {
    const { scene, selection } = this.state
    const page = selection
      .flatMap((id) => [id, ...ancestorsOf(scene, id)])
      .find((id) => scene.elements[id]!.kind === 'section')
    const inside = page ? withDescendants(scene, [page]) : scene.order
    const old = inside.find((id) => scene.elements[id]!.kind === 'group' && scene.elements[id]!.name === legendName)
    const oldParts = new Set(old ? withDescendants(scene, [old]) : [])
    const used = inside.filter((id) => !oldParts.has(id) && !isHidden(scene, id)).map((id) => scene.elements[id]!)

    const visible = used.filter((e) => e.kind !== 'group')
    const bounds = page ? scene.elements[page]! : unionBounds(visible.map(boundsOf))
    if (!bounds) return false
    const previous = old ? unionBounds(drawablesIn(scene, [old]).map(boundsOf)) : null
    const corner = previous ?? { x: page ? bounds.x + 24 : bounds.x + bounds.width + 40, y: bounds.y + (page ? 40 : 0) }
    const legend = buildLegend(used, corner, old ? drawablesIn(scene, [old]) : [])
    if (!legend) return false
    const removed = old ? removeOperations(scene, [old]) : []
    const kept = applyOperations(scene, removed).scene
    const adds = legend.map((element, i): Operation => ({
      type: 'add',
      element: element.parent === null ? { ...element, parent: page ?? null } : element,
      index: kept.order.length + i
    }))
    const added = applyOperations(kept, adds).scene
    this.commit([...removed, ...adds, ...restructure(added)], [legend[0]!.id])
    if (this.state.scene.elements[legend[0]!.id]) this.glideIntoView(unionBounds(legend.filter((e) => e.kind !== 'group').map(boundsOf)))
    return true
  }

  /** Puts other elements where one was, together in a group with its name. */
  replaceWithGroup(id: ElementId, elements: readonly SceneElement[]): void {
    const { scene } = this.state
    const old = scene.elements[id]
    if (!old || elements.length === 0) return
    const { parent, name, layerSet } = old
    const group = { ...createElement('group', { x: 0, y: 0, width: 0, height: 0 }, name), parent, layerSet }
    const index = scene.order.indexOf(id)
    const added = [group, ...elements.map((e) => ({ ...e, parent: group.id }))]
    const turns = old.rotation ? rotatePatches(elements, centreOf(old), old.rotation) : {}
    this.commit(
      [
        { type: 'remove', id },
        ...added.map((element, i): Operation => ({ type: 'add', element, index: index + i })),
        ...Object.entries(turns).map(([turned, patch]): Operation => ({ type: 'update', id: turned, patch }))
      ],
      [group.id]
    )
  }

  /** Puts a picture behind everything on its page and locks it, as a map to draw on. */
  useAsBackground(): void {
    const ids = this.editableSelection()
    this.commit([
      ...ids.map((id): Operation => ({ type: 'update', id, patch: { locked: true } })),
      ...arrangeOperations(this.state.scene, ids, 'back')
    ], [])
  }

  /** Adds copies of elements from outside the drawing, centred on a point. Selects them, unless told not to. */
  addCopies(elements: readonly SceneElement[], centre: Point = toCanvas(this.state.camera, this.viewCentre()), isSelected = true): void {
    const bounds = unionBounds(elements.filter((e) => e.kind !== 'group').map(boundsOf))
    if (!bounds) return
    const from = centreOf(bounds)
    this.insertCopies(elements, { x: Math.round(centre.x - from.x), y: Math.round(centre.y - from.y) }, false)
    if (!isSelected) this.set({ selection: [] })
    this.setTool('select')
  }

  private insertCopies(elements: readonly SceneElement[], offset: Point, keepParents: boolean, raiseTo: Marking | null = null, isWarned = false): void {
    if (elements.length === 0) return
    const { scene } = this.state
    const pages = elements.filter((e) => e.kind === 'section')
    const isTaken = limitMove(scene, pages.map((e) => ({ ...e, id: '' })), offset) !== offset
    // Pages that would land on others go to the end of the row.
    if (isTaken) offset = { x: this.nextPagePosition().x - unionBounds(pages)!.x, y: 0 }
    const ids = new Map(elements.map((e) => [e.id, crypto.randomUUID() as ElementId]))
    const copies: SceneElement[] = []
    for (const element of elements) {
      const outside = keepParents ? element.parent : null
      // Numbered names count up, so a copy of "Radar 1" is "Radar 2".
      const label = /^(.+) \d+$/.exec(element.name)?.[1]
      const moveAttachment = (attachment: Attachment | null) => {
        const id = attachment && ids.get(attachment.id)
        return id ? { ...attachment, id } : null
      }
      const shift = (p: Point) => ({ x: p.x + offset.x, y: p.y + offset.y })
      copies.push({
        ...element,
        id: ids.get(element.id)!,
        parent: (element.parent && ids.get(element.parent)) ?? outside,
        name: label ? this.nextName(label, copies) : element.name,
        ...shift(element),
        points: element.points.map(shift),
        path: element.path.map(shift),
        startAttachment: moveAttachment(element.startAttachment),
        endAttachment: moveAttachment(element.endAttachment)
      })
    }
    const adds: Operation[] = copies.map((element, i) => ({ type: 'add', element, index: scene.order.length + i }))
    const added = applyOperations(scene, adds).scene
    const copied = new Set(copies.map((e) => e.id))
    const selection = copies.filter((e) => !e.parent || !copied.has(e.parent)).map((e) => e.id)
    // A section's contents come with it, so only the outermost copies need placing.
    const raise: Operation[] = raiseTo ? [{ type: 'settings', patch: { marking: raiseTo } }] : []
    const isDone = this.commit([...raise, ...adds, ...restructure(added)], selection, selection, isWarned)
    if (isTaken && isDone) this.showBounds(unionBounds(this.selectedElements().map(boundsOf)))
  }

  moveSelection(delta: Point): void {
    const moving = this.movingElements()
    this.setPreview(movePatches(moving, limitMove(this.state.scene, moving, delta)))
    this.commitPreview()
  }

  /** Turns the selection around its middle. */
  rotateSelection(degrees: number): void {
    const elements = this.selectedElements()
    const bounds = unionBounds(elements.map(boundsOf))
    if (!bounds || elements.some((e) => e.kind === 'section')) return
    this.setPreview(rotatePatches(elements, centreOf(bounds), degrees))
    this.commitPreview()
  }

  /** Lines up what's selected. */
  alignSelection(alignment: Alignment): void {
    this.setPreview(alignPatches(unitsIn(this.state.scene, this.editableSelection()), alignment))
    this.commitPreview()
  }

  /** Lays out joined shapes neatly. Returns whether there was anything to tidy. */
  tidyUp(): boolean {
    const { scene, selection } = this.state
    const patches = tidyPatches(scene, selection)
    this.setPreview(patches)
    this.commitPreview()
    return Object.keys(patches).length > 0
  }

  distributeSelection(direction: Direction): void {
    this.setPreview(distributePatches(unitsIn(this.state.scene, this.editableSelection()), direction))
    this.commitPreview()
  }

  /** Adds elements that were made elsewhere, such as by an AI agent, as one step. Returns whether they were added. */
  addElements(elements: readonly SceneElement[]): boolean {
    const { scene } = this.state
    const placed = elements.filter((e) => !e.parent).map((e) => e.id)
    return this.commit(elements.map((element, i) => ({ type: 'add', element, index: scene.order.length + i })), [], placed)
  }

  /** Changes elements as one step. Returns whether they were changed. */
  changeElements(patches: Patches): boolean {
    const before = this.state.scene
    this.setPreview(patches)
    this.commitPreview()
    return this.state.scene !== before
  }

  /** Removes elements as one step, with everything in them. */
  removeElements(ids: readonly ElementId[]): boolean {
    return this.commit(removeOperations(this.state.scene, ids), [])
  }

  // Selection and tools

  /** The parts of the selection that can be styled and resized, with groups opened up. */
  selectedElements(): SceneElement[] {
    const { scene, selection } = this.state
    return drawablesIn(scene, selection).filter((e) => !isLocked(scene, e.id) && !isHidden(scene, e.id))
  }

  /** The selection and everything carried along when it moves, even locked contents of a section. */
  movingElements(): SceneElement[] {
    return movablesIn(this.state.scene, this.editableSelection())
  }

  private editableSelection(): ElementId[] {
    const { scene, selection } = this.state
    return selection.filter((id) => !isLocked(scene, id))
  }

  select(selection: readonly ElementId[]): void {
    this.set({ selection, timesSelected: this.state.timesSelected + 1 })
  }

  toggleSelected(id: ElementId): void {
    const { selection } = this.state
    this.select(selection.includes(id) ? selection.filter((other) => other !== id) : [...selection, id])
  }

  selectAll(): void {
    const { scene } = this.state
    const available = scene.order.filter((id) => !isLocked(scene, id) && !isHidden(scene, id))
    this.set({ selection: outermost(scene, available), tool: 'select' })
  }

  openDialog(dialog: Dialog | null): void {
    this.set({ dialog, markingRequest: null, heldChange: null, heldPaste: null, find: null })
  }

  setTool(tool: Tool): void {
    this.set({ tool })
  }

  // View

  setView(view: Size): void {
    this.set({ view })
    const { focused, scene } = this.state
    const section = focused && scene.elements[focused.id]
    if (section) this.set({ camera: focusOn(section, view), focused })
  }

  /** The sections to go through, in the order they're presented. Masters come last. */
  focusableSections(): SceneElement[] {
    const sections = visibleElements(this.state.scene).filter((e) => e.kind === 'section')
    return [...sections.filter((e) => !e.isMaster), ...sections.filter((e) => e.isMaster)]
  }

  /** Fills the view with a section, until the view is moved or there's a click beside it. */
  focusSection(id: ElementId): void {
    const { scene, camera, view, focused } = this.state
    const section = scene.elements[id]
    if (section?.kind !== 'section') return
    this.set({ focused: { id, before: focused?.before ?? camera }, selection: [], tool: 'select' })
    this.glideTo(focusOn(section, view))
  }

  /** Goes to the next section, or to the one before with -1. */
  focusNext(by: number): void {
    const sections = this.focusableSections()
    const index = sections.findIndex((e) => e.id === this.state.focused?.id)
    const next = sections[index + by]
    if (index >= 0 && next) this.focusSection(next.id)
  }

  /** Goes back to what was in view before, or stays here. */
  leaveFocus(goesBack: boolean): void {
    const { focused } = this.state
    if (!focused) return
    this.set({ focused: null })
    if (goesBack) this.glideTo(focused.before)
  }

  private stopGliding(): void {
    if (this.glideFrame !== null) cancelAnimationFrame(this.glideFrame)
    this.glideFrame = null
  }

  private glideTo(to: Camera): void {
    this.stopGliding()
    // Outside a browser, or for people who'd rather not see things move, it's there at once.
    if (typeof requestAnimationFrame === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return this.set({ camera: to }, true)
    const from = this.state.camera
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / glideTime))
      this.glideFrame = t < 1 ? requestAnimationFrame(step) : null
      this.set({ camera: t < 1 ? cameraBetween(from, to, this.state.view, 1 - (1 - t) ** 3) : to }, true)
    }
    this.glideFrame = requestAnimationFrame(step)
  }

  panBy(screenDelta: Point): void {
    const { camera } = this.state
    this.set({
      camera: { ...camera, x: camera.x + screenDelta.x / camera.zoom, y: camera.y + screenDelta.y / camera.zoom }
    })
  }

  zoomBy(factor: number, anchor: Point = this.viewCentre()): void {
    // Looking closer still is about the same section.
    this.set({ camera: zoomAt(this.state.camera, anchor, this.state.camera.zoom * factor), focused: factor >= 1 ? this.state.focused : null })
  }

  resetZoom(): void {
    this.set({ camera: zoomAt(this.state.camera, this.viewCentre(), 1) })
  }

  zoomToFit(): void {
    this.showBounds(unionBounds(visibleElements(this.state.scene).map(boundsOf)))
  }

  /** Moves the view so that a point on the canvas is in its middle. */
  centreOn({ x, y }: Point): void {
    const { camera, view } = this.state
    this.set({ camera: { ...camera, x: x - view.width / camera.zoom / 2, y: y - view.height / camera.zoom / 2 } })
  }

  /** Whether all of an area can be seen. */
  private isInView(bounds: Bounds): boolean {
    const { camera, view } = this.state
    return (
      bounds.x >= camera.x &&
      bounds.y >= camera.y &&
      bounds.x + bounds.width <= camera.x + view.width / camera.zoom &&
      bounds.y + bounds.height <= camera.y + view.height / camera.zoom
    )
  }

  /** Pans to an area that can't all be seen. Only zooms out if it wouldn't fit otherwise. */
  private glideIntoView(bounds: Bounds | null): void {
    const { camera, view } = this.state
    if (!bounds || view.width <= 0 || this.isInView(bounds)) return
    this.leaveFocus(false)
    this.glideTo(fitBounds(bounds, view, 48, camera.zoom))
  }

  /** Selects something and brings it into view, unless it's there already. */
  reveal(id: ElementId): void {
    const { scene, camera, view } = this.state
    const bounds = unionBounds(drawablesIn(scene, [id]).map(boundsOf))
    this.set({ selection: [id], tool: 'select' })
    if (!bounds) return
    const isTiny = Math.max(bounds.width, bounds.height) * camera.zoom < 12
    if (this.isInView(bounds) && !isTiny) return
    // Small things are shown at their real size, not blown up to fill the window.
    const fitted = fitBounds(bounds, view)
    const zoom = Math.min(1, fitted.zoom)
    const { x, y } = centreOf(bounds)
    this.set({ camera: { zoom, x: x - view.width / zoom / 2, y: y - view.height / zoom / 2 } })
  }

  lookFor(query: string, matchCase: boolean): void {
    this.set({ find: { query, matchCase, current: null } })
  }

  /** Selects what a match is in, and moves the view if the match itself can't be read there. */
  goToMatch(match: FoundMatch): void {
    const { scene, find, camera } = this.state
    const element = scene.elements[match.id]
    if (!find || !element) return
    this.set({ find: { ...find, current: match }, selection: [match.id], tool: 'select' })
    const mark = findMarks(element, find.query, find)[match.index]
    if (mark?.inTitle) return this.showTitle(element)
    const box = unionBounds(mark?.boxes ?? [])
    if (!box) return
    const middle = rotatePoint(centreOf(box), centreOf(element), element.rotation)
    const turned = { ...box, x: middle.x - box.width / 2, y: middle.y - box.height / 2 }
    const letters = mark!.boxes[0]!.height
    // Letters too small to read are brought closer.
    const wanted = letters * camera.zoom < 10 ? 14 / letters : camera.zoom
    const zoom = Math.min(wanted, fitBounds(turned, this.state.view, 48, maximumZoom).zoom)
    this.bringIntoView(turned, zoom)
  }

  /** Titles are the same size at any zoom, but are cut short above a section that looks narrow. */
  private showTitle({ x, y, width, name }: SceneElement): void {
    const { camera, view } = this.state
    const onScreen = Math.min((name.length + 1) * titleLetterWidth, view.width * 0.8)
    const zoom = Math.min(maximumZoom, Math.max(camera.zoom, onScreen / width))
    this.bringIntoView({ x, y: y - titleHeight / zoom, width: onScreen / zoom, height: titleHeight / zoom }, zoom)
  }

  private bringIntoView(bounds: Bounds, zoom: number): void {
    const { camera, view } = this.state
    if (view.width === 0) return
    const { x, y, width, height } = toScreen({ ...camera, zoom }, bounds)
    const edge = 24
    // The settings and the find window cover the top.
    const top = Math.min(190, view.height / 3)
    const isReadable = zoom === camera.zoom && x >= edge && y >= top && x + width <= view.width - edge && y + height <= view.height - edge
    if (isReadable) return
    const middle = centreOf(bounds)
    this.set({ camera: { zoom, x: middle.x - view.width / zoom / 2, y: middle.y - view.height / zoom / 2 } })
  }

  private showBounds(bounds: Bounds | null): void {
    this.set({ camera: bounds && this.state.view.width > 0 ? fitBounds(bounds, this.state.view) : { ...defaultCamera } })
  }

  private viewCentre(): Point {
    return { x: this.state.view.width / 2, y: this.state.view.height / 2 }
  }
}
