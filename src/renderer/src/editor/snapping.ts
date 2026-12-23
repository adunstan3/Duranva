import type { Bounds, Handle, Point } from '../scene/geometry'

/** A line showing what something has lined up with. */
export interface Guide {
  /** `x` is a vertical line at that x position. */
  readonly axis: 'x' | 'y'
  readonly at: number
  readonly from: number
  readonly to: number
}

export interface Snapped {
  /** How much further to move so that things line up. */
  readonly nudge: Point
  readonly guides: readonly Guide[]
}

type Axis = Guide['axis']
const sizes = { x: 'width', y: 'height' } as const
const span = (box: Bounds, axis: Axis) => [box[axis], box[axis] + box[sizes[axis]]] as const
const lines = (box: Bounds, axis: Axis) => {
  const [start, end] = span(box, axis)
  return [start, (start + end) / 2, end]
}

function nudgeFor(own: readonly number[], targets: readonly Bounds[], axis: Axis, reach: number): number {
  let best = Infinity
  for (const target of targets) {
    for (const line of lines(target, axis)) {
      for (const mine of own) if (Math.abs(line - mine) < Math.abs(best)) best = line - mine
    }
  }
  return Math.abs(best) <= reach ? best : 0
}

function guidesFor(own: readonly number[], box: Bounds, targets: readonly Bounds[], axis: Axis): Guide[] {
  const other = axis === 'x' ? 'y' : 'x'
  const found = new Map<number, Guide>()
  for (const target of targets) {
    for (const at of lines(target, axis)) {
      if (!own.some((mine) => Math.abs(mine - at) < 0.01)) continue
      const key = Math.round(at * 100)
      const previous = found.get(key)
      const ends = [...span(box, other), ...span(target, other), ...(previous ? [previous.from, previous.to] : [])]
      found.set(key, { axis, at, from: Math.min(...ends), to: Math.max(...ends) })
    }
  }
  return [...found.values()]
}

/** Lines up a box being moved with the edges and middles of others. A nudge in `wanted` comes first. */
export function snapMove(box: Bounds, targets: readonly Bounds[], reach: number, wanted: Partial<Point> = {}): Snapped {
  const nudge = {
    x: wanted.x ?? nudgeFor(lines(box, 'x'), targets, 'x', reach),
    y: wanted.y ?? nudgeFor(lines(box, 'y'), targets, 'y', reach)
  }
  const moved = { ...box, x: box.x + nudge.x, y: box.y + nudge.y }
  return {
    nudge,
    guides: (['x', 'y'] as const).flatMap((axis) => guidesFor(lines(moved, axis), moved, targets, axis))
  }
}

/** Lines up only the edges that a resize handle is moving. */
export function snapResize(box: Bounds, handle: Handle, targets: readonly Bounds[], reach: number): Snapped {
  const edges = {
    x: handle.includes('w') ? [box.x] : handle.includes('e') ? [box.x + box.width] : [],
    y: handle.includes('n') ? [box.y] : handle.includes('s') ? [box.y + box.height] : []
  }
  const nudge = { x: nudgeFor(edges.x, targets, 'x', reach), y: nudgeFor(edges.y, targets, 'y', reach) }
  return {
    nudge,
    guides: (['x', 'y'] as const).flatMap((axis) =>
      guidesFor(edges[axis].map((edge) => edge + nudge[axis]), box, targets, axis)
    )
  }
}

/**
 * How much further to drag a handle to make a nearly square box exactly square, or as tall as
 * `proportion` says, compared to its width. A corner can change either side, so it leaves alone the
 * one that has already lined up with something.
 */
export function squareNudge(box: Bounds, handle: Handle, reach: number, linedUp?: Axis, proportion = 1): Point | null {
  const changesWidth = handle.length === 1 ? handle === 'e' || handle === 'w' : linedUp !== 'x'
  const gap = changesWidth ? box.height / proportion - box.width : box.width * proportion - box.height
  if (Math.abs(gap) > reach) return null
  return changesWidth
    ? { x: handle.includes('w') ? -gap : gap, y: 0 }
    : { x: 0, y: handle.includes('n') ? -gap : gap }
}
