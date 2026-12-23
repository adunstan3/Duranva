import { createElement } from '../scene/defaults'
import { boundsIntersect, unionBounds, type Bounds, type Point } from '../scene/geometry'
import {
  applyOperations,
  elementsInOrder,
  emptyScene,
  type Attachment,
  type ElementId,
  type ElementKind,
  type ElementPatch,
  type Operation,
  type Scene,
  type SceneElement
} from '../scene/model'
import {
  arrangeOperations,
  drawablesIn,
  groupOperations,
  isHidden,
  isLocked,
  moveInTreeOperations,
  outermost,
  removeOperations,
  restructure,
  ungroupOperations,
  visibleElements,
  withDescendants,
  type Arrangement,
  type DropPosition
} from '../scene/tree'
import { completePatch } from '../text/layout'
import { fitBounds, zoomAt, type Camera, type Size } from './camera'
import { completePatches, solveArrow } from '../arrows/solve'
import { movePatches, type Patches } from './transform'

export type Tool = 'select' | 'hand' | 'line' | Exclude<ElementKind, 'group'>

export interface EditorState {
  readonly scene: Scene
  readonly selection: readonly ElementId[]
  readonly tool: Tool
  readonly camera: Camera
  /** Changes shown during a drag. They join the scene and history only when committed. */
  readonly preview: Patches
  /** The element whose text is being typed. A new text box joins the scene once it has text. */
  readonly editing: { readonly element: SceneElement; readonly isNew: boolean } | null
  readonly canUndo: boolean
  readonly canRedo: boolean
}

interface HistoryEntry {
  readonly undo: readonly Operation[]
  readonly redo: readonly Operation[]
}

const defaultCamera: Camera = { x: 0, y: 0, zoom: 1 }

/** Holds the open document and everything the interface needs to show it. */
export class Editor {
  private state: EditorState = {
    scene: emptyScene,
    selection: [],
    tool: 'select',
    camera: defaultCamera,
    preview: {},
    editing: null,
    canUndo: false,
    canRedo: false
  }
  private undoStack: HistoryEntry[] = []
  private redoStack: HistoryEntry[] = []
  private view: Size = { width: 0, height: 0 }
  private readonly listeners = new Set<() => void>()

  readonly getState = (): EditorState => this.state

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(changes: Partial<EditorState>): void {
    this.state = {
      ...this.state,
      ...changes,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0
    }
    for (const listener of this.listeners) listener()
  }

  // Document

  /** Replaces the drawing and forgets the history of the previous one. */
  load(scene: Scene): void {
    this.undoStack = []
    this.redoStack = []
    this.set({ scene, selection: [], tool: 'select', preview: {}, editing: null })
    this.zoomToFit()
  }

  /** Makes one undoable change, however many operations it contains. */
  commit(operations: readonly Operation[], selection = this.state.selection): void {
    if (operations.length === 0) return this.set({ preview: {}, selection })
    const { scene, inverses } = applyOperations(this.state.scene, operations)
    this.undoStack.push({ undo: inverses, redo: operations })
    this.redoStack = []
    this.set({ scene, preview: {}, selection })
  }

  undo(): void {
    const entry = this.undoStack.pop()
    if (!entry) return
    this.redoStack.push(entry)
    this.replay(entry.undo)
  }

  redo(): void {
    const entry = this.redoStack.pop()
    if (!entry) return
    this.undoStack.push(entry)
    this.replay(entry.redo)
  }

  private replay(operations: readonly Operation[]): void {
    const { scene } = applyOperations(this.state.scene, operations)
    this.set({ scene, preview: {}, selection: this.state.selection.filter((id) => scene.elements[id]) })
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
    this.commit(operations)
  }

  addShape(kind: ElementKind, bounds: Bounds): void {
    this.insert(createElement(kind, bounds, this.nextName(kind)))
  }

  addArrow(arrow: SceneElement): void {
    const { scene } = this.state
    this.insert({ ...arrow, name: this.nextName('arrow'), ...solveArrow(arrow, (id) => scene.elements[id]) })
  }

  private insert(element: SceneElement): void {
    this.commit([{ type: 'add', element, index: this.state.scene.order.length }], [element.id])
  }

  private nextName(kind: ElementKind, others: readonly SceneElement[] = []): string {
    const label = kind.charAt(0).toUpperCase() + kind.slice(1)
    const pattern = new RegExp(`^${label} (\\d+)$`)
    const numbers = [...elementsInOrder(this.state.scene), ...others].map((e) => Number(e.name.match(pattern)?.[1] ?? 0))
    return `${label} ${Math.max(0, ...numbers) + 1}`
  }

  /** Changes how the selection looks. A preview is shown but isn't recorded. */
  styleSelection(patch: ElementPatch, previewOnly = false): void {
    this.setPreview(Object.fromEntries(this.selectedElements().map((e) => [e.id, patch])))
    if (!previewOnly) this.commitPreview()
  }

  // Text

  startEditing(id: ElementId): void {
    const { scene } = this.state
    const element = scene.elements[id]
    if (element && element.kind !== 'group' && !isLocked(scene, id)) this.set({ editing: { element, isNew: false }, selection: [id], tool: 'select' })
  }

  startNewText(position: Point, width: number): void {
    const element = createElement('text', { ...position, width, height: 0 }, this.nextName('text'))
    const sized = { ...element, ...completePatch(element, {}) }
    this.set({ editing: { element: sized, isNew: true }, selection: [], tool: 'select' })
  }

  setEditingText(text: string): void {
    const { editing } = this.state
    if (!editing) return
    const { element } = editing
    this.set({ editing: { ...editing, element: { ...element, ...completePatch(element, { text }) } } })
  }

  finishEditing(): void {
    const { editing, scene } = this.state
    if (!editing) return
    this.set({ editing: null })
    const { element, isNew } = editing
    const isEmptyBox = element.kind === 'text' && element.text.trim() === ''
    if (isNew) {
      if (!isEmptyBox) this.insert(element)
    } else if (isEmptyBox) {
      this.commit(removeOperations(scene, [element.id]), [])
    } else if (element.text !== scene.elements[element.id]?.text) {
      this.setPreview({ [element.id]: { text: element.text } })
      this.commitPreview()
    }
  }

  deleteSelection(): void {
    this.commit(removeOperations(this.state.scene, this.editableSelection()), [])
  }

  // Groups and layers

  groupSelection(): void {
    const { scene } = this.state
    const ids = outermost(scene, this.editableSelection())
    if (ids.length < 2) return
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

  // Copies

  /** The selection with its contents, ready for the clipboard. */
  copySelection(): SceneElement[] {
    const { scene, selection } = this.state
    return withDescendants(scene, selection).map((id) => scene.elements[id]!)
  }

  duplicateSelection(): void {
    this.insertCopies(this.copySelection(), { x: 20, y: 20 }, true)
  }

  /** Pastes with an offset, or in the middle of the view if that would be out of sight. */
  paste(elements: readonly SceneElement[], offset: Point): void {
    const bounds = unionBounds(elements.filter((e) => e.kind !== 'group'))
    if (!bounds) return
    const { camera } = this.state
    const view = { x: camera.x, y: camera.y, width: this.view.width / camera.zoom, height: this.view.height / camera.zoom }
    const isVisible = boundsIntersect(view, { ...bounds, x: bounds.x + offset.x, y: bounds.y + offset.y })
    const centred = {
      x: view.x + view.width / 2 - bounds.x - bounds.width / 2,
      y: view.y + view.height / 2 - bounds.y - bounds.height / 2
    }
    this.insertCopies(elements, isVisible ? offset : centred, false)
  }

  private insertCopies(elements: readonly SceneElement[], offset: Point, keepParents: boolean): void {
    if (elements.length === 0) return
    const { scene } = this.state
    const ids = new Map(elements.map((e) => [e.id, crypto.randomUUID() as ElementId]))
    const copies: SceneElement[] = []
    for (const element of elements) {
      const outside = keepParents ? element.parent : null
      const isAutoNamed = new RegExp(`^${element.kind} \\d+$`, 'i').test(element.name)
      const moveAttachment = (attachment: Attachment | null) => {
        const id = attachment && ids.get(attachment.id)
        return id ? { ...attachment, id } : null
      }
      const shift = (p: Point) => ({ x: p.x + offset.x, y: p.y + offset.y })
      copies.push({
        ...element,
        id: ids.get(element.id)!,
        parent: (element.parent && ids.get(element.parent)) ?? outside,
        name: isAutoNamed ? this.nextName(element.kind, copies) : element.name,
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
    this.commit([...adds, ...restructure(added)], selection)
  }

  moveSelection(delta: Point): void {
    this.setPreview(movePatches(this.selectedElements(), delta))
    this.commitPreview()
  }

  // Selection and tools

  /** The parts of the selection that can be moved and styled, with groups opened up. */
  selectedElements(): SceneElement[] {
    const { scene, selection } = this.state
    return drawablesIn(scene, selection).filter((e) => !isLocked(scene, e.id) && !isHidden(scene, e.id))
  }

  private editableSelection(): ElementId[] {
    const { scene, selection } = this.state
    return selection.filter((id) => !isLocked(scene, id))
  }

  select(selection: readonly ElementId[]): void {
    this.set({ selection })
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

  setTool(tool: Tool): void {
    this.set({ tool })
  }

  // View

  setView(view: Size): void {
    this.view = view
  }

  panBy(screenDelta: Point): void {
    const { camera } = this.state
    this.set({
      camera: { ...camera, x: camera.x + screenDelta.x / camera.zoom, y: camera.y + screenDelta.y / camera.zoom }
    })
  }

  zoomBy(factor: number, anchor: Point = this.viewCentre()): void {
    this.set({ camera: zoomAt(this.state.camera, anchor, this.state.camera.zoom * factor) })
  }

  resetZoom(): void {
    this.set({ camera: zoomAt(this.state.camera, this.viewCentre(), 1) })
  }

  zoomToFit(): void {
    const bounds = unionBounds(visibleElements(this.state.scene))
    this.set({ camera: bounds && this.view.width > 0 ? fitBounds(bounds, this.view) : defaultCamera })
  }

  private viewCentre(): Point {
    return { x: this.view.width / 2, y: this.view.height / 2 }
  }
}
