import type { DrawingInfo } from '../../../shared/sharing'
import type { Patches } from '../editor/transform'
import type { Point } from '../scene/geometry'
import type { ElementId } from '../scene/model'
import type { Change, LiveDocument } from './change'

/** Goes up when apps from before can no longer take part. Those are asked to update. */
export const liveVersion = 1

/** Where someone is pointing, and what they've selected. */
export interface Presence {
  readonly cursor: Point | null
  readonly selection: readonly ElementId[]
  /** Where the things are that they're dragging right now. Not a change until it's let go. */
  readonly moving: Patches
}

/** Someone who has the drawing open. A person can have it open more than once. */
export interface Participant extends Presence {
  readonly session: number
  readonly person: string
  readonly name: string
  /** Counts up from 0 in each drawing. */
  readonly colour: number
}

export type ToServer =
  /** Comes first. `client` stays the same when a lost connection is made again. */
  | { readonly type: 'open'; readonly token: string; readonly drawing: string; readonly client: string; readonly version: number }
  /** `seen` is the latest revision that this was made on. Numbers count up from 1. */
  | { readonly type: 'change'; readonly number: number; readonly seen: number; readonly change: Change }
  | ({ readonly type: 'presence' } & Presence)

export type FromServer =
  | {
      readonly type: 'ready'
      readonly info: DrawingInfo
      readonly accepted: readonly string[]
      readonly document: LiveDocument
      readonly revision: number
      /** Changes when the server has started again, which can have lost the last second of changes. */
      readonly instance: string
      /** The number of the last change that arrived from this client. */
      readonly last: number
      readonly session: number
      readonly people: readonly Participant[]
    }
  /** `number` is there for whoever made the change. `isAsSent` means that nothing was combined or repaired. */
  | { readonly type: 'changed'; readonly revision: number; readonly change: Change; readonly number?: number; readonly isAsSent?: boolean }
  | { readonly type: 'refused'; readonly number: number; readonly message: string }
  /** Everything up to this revision is stored. */
  | { readonly type: 'saved'; readonly revision: number }
  | { readonly type: 'info'; readonly info: DrawingInfo }
  | { readonly type: 'joined'; readonly participant: Participant }
  | ({ readonly type: 'presence'; readonly session: number } & Presence)
  | { readonly type: 'left'; readonly session: number }
  /** Someone has said something. The comments themselves are asked for separately. */
  | { readonly type: 'comments' }
  /** Shows that the connection still works. */
  | { readonly type: 'alive' }
  | { readonly type: 'ended'; readonly reason: 'signed-out' | 'gone' | 'outdated' | 'failed'; readonly message: string }
