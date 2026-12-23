import { unionBounds, type Bounds, type Point } from '../scene/geometry'
import {
  applyOperations,
  elementsInOrder,
  emptyScene,
  type ElementId,
  type ElementPatch,
  type Operation,
  type Scene,
  type SceneElement,
  type ShapeKind
} from '../scene/model'
import { fitBounds, zoomAt, type Camera, type Size } from './camera'

export type Tool = 'select' | 'hand' | ShapeKind

export type Patches = Readonly<Record<ElementId, ElementPatch>>

export interface EditorState {
  readonly scene: Scene
  readonly selection: readonly ElementId[]
  readonly tool: Tool
  readonly camera: Camera
  /** Changes shown during a drag. They join the scene and history only when committed. */
  readonly preview: Patches
  readonly canUndo: boolean
  readonly canRedo: boolean
}

interface HistoryEntry {
  readonly undo: readonly Operation[]
  readonly redo: readonly Operation[]
}

const defaultStyle = { fill: '#C1D2DE', stroke: '#084A79', strokeWidth: 2, opacity: 1 }
const defaultCamera: Camera = { x: 0, y: 0, zoom: 1 }

/** Holds the open document and everything the interface needs to show it. */
export class Editor {
  private state: EditorState = {
    scene: emptyScene,
    selection: [],
    tool: 'select',
    camera: defaultCamera,
    preview: {},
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
    this.commit(Object.entries(this.state.preview).map(([id, patch]) => ({ type: 'update', id, patch })))
  }

  addShape(kind: ShapeKind, bounds: Bounds): void {
    const { scene } = this.state
    const label = kind.charAt(0).toUpperCase() + kind.slice(1)
    const numbers = elementsInOrder(scene).map((e) => Number(e.name.match(new RegExp(`^${label} (\\d+)$`))?.[1] ?? 0))
    const element: SceneElement = {
      id: crypto.randomUUID(),
      kind,
      name: `${label} ${Math.max(0, ...numbers) + 1}`,
      ...bounds,
      ...defaultStyle
    }
    this.commit([{ type: 'add', element, index: scene.order.length }], [element.id])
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

export function movePatches(elements: readonly SceneElement[], delta: Point): Patches {
  return Object.fromEntries(elements.map((e) => [e.id, { x: e.x + delta.x, y: e.y + delta.y }]))
}
