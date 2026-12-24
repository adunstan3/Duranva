import { applyOperations, type Operation, type Scene } from '../scene/model'

/** One change, and what takes it back. */
export interface HistoryEntry {
  readonly undo: readonly Operation[]
  readonly redo: readonly Operation[]
}

/** Remembers what the user did. In a shared drawing that's only their own changes. */
export interface History {
  readonly canUndo: boolean
  readonly canRedo: boolean
  record(before: Scene, after: Scene, entry: HistoryEntry): void
  /** Adds to the latest step, so that undoing it takes everything back at once. */
  amend(before: Scene, after: Scene, entry: HistoryEntry): void
  /** The scene as it is afterwards, or null if there's nothing to undo. */
  undo(scene: Scene): Scene | null
  redo(scene: Scene): Scene | null
}

export class LocalHistory implements History {
  private readonly undoStack: HistoryEntry[] = []
  private redoStack: HistoryEntry[] = []

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  record(_before: Scene, _after: Scene, entry: HistoryEntry): void {
    this.undoStack.push(entry)
    this.redoStack = []
  }

  amend(before: Scene, after: Scene, { undo, redo }: HistoryEntry): void {
    const step = this.undoStack.pop()
    this.record(before, after, step ? { undo: [...undo, ...step.undo], redo: [...step.redo, ...redo] } : { undo, redo })
  }

  undo(scene: Scene): Scene | null {
    const entry = this.undoStack.pop()
    if (!entry) return null
    this.redoStack.push(entry)
    return applyOperations(scene, entry.undo).scene
  }

  redo(scene: Scene): Scene | null {
    const entry = this.redoStack.pop()
    if (!entry) return null
    this.undoStack.push(entry)
    return applyOperations(scene, entry.redo).scene
  }
}
