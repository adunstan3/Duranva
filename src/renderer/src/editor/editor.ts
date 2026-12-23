import { createElement } from '../scene/defaults'
import { unionBounds, type Bounds, type Point } from '../scene/geometry'
import {
  applyOperations,
  elementsInOrder,
  emptyScene,
  type ElementId,
  type ElementKind,
  type ElementPatch,
  type Operation,
  type Scene,
  type SceneElement
} from '../scene/model'
import { completePatch } from '../text/layout'
import { fitBounds, zoomAt, type Camera, type Size } from './camera'
import { movePatches, type Patches } from './transform'

export type Tool = 'select' | 'hand' | ElementKind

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

  setPreview(preview: Patches): void {
    this.set({ preview })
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

  private insert(element: SceneElement): void {
    this.commit([{ type: 'add', element, index: this.state.scene.order.length }], [element.id])
  }

  private nextName(kind: ElementKind): string {
    const label = kind.charAt(0).toUpperCase() + kind.slice(1)
    const pattern = new RegExp(`^${label} (\\d+)$`)
    const numbers = elementsInOrder(this.state.scene).map((e) => Number(e.name.match(pattern)?.[1] ?? 0))
    return `${label} ${Math.max(0, ...numbers) + 1}`
  }

  /** Changes how the selection looks. A preview is shown but isn't recorded. */
  styleSelection(patch: ElementPatch, previewOnly = false): void {
    this.setPreview(Object.fromEntries(this.selectedElements().map((e) => [e.id, completePatch(e, patch)])))
    if (!previewOnly) this.commitPreview()
  }

  // Text

  startEditing(id: ElementId): void {
    const element = this.state.scene.elements[id]
    if (element) this.set({ editing: { element, isNew: false }, selection: [id], tool: 'select' })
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
      this.commit([{ type: 'remove', id: element.id }], [])
    } else if (element.text !== scene.elements[element.id]?.text) {
      const { id, text, height } = element
      this.commit([{ type: 'update', id, patch: { text, height } }])
    }
  }

  deleteSelection(): void {
    this.commit(
      this.state.selection.map((id) => ({ type: 'remove', id })),
      []
    )
  }

  moveSelection(delta: Point): void {
    this.setPreview(movePatches(this.selectedElements(), delta))
    this.commitPreview()
  }

  // Selection and tools

  selectedElements(): SceneElement[] {
    const selected = new Set(this.state.selection)
    return elementsInOrder(this.state.scene).filter((e) => selected.has(e.id))
  }

  select(selection: readonly ElementId[]): void {
    this.set({ selection })
  }

  toggleSelected(id: ElementId): void {
    const { selection } = this.state
    this.select(selection.includes(id) ? selection.filter((other) => other !== id) : [...selection, id])
  }

  selectAll(): void {
    this.set({ selection: this.state.scene.order, tool: 'select' })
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
    const bounds = unionBounds(elementsInOrder(this.state.scene))
    this.set({ camera: bounds ? fitBounds(bounds, this.view) : defaultCamera })
  }

  private viewCentre(): Point {
    return { x: this.view.width / 2, y: this.view.height / 2 }
  }
}
