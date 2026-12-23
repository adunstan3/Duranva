import type { Point } from '../scene/geometry'
import type { ElementPatch } from '../scene/model'
import { simplify, type Side } from './routing'

/**
 * A square-cornered arrow that someone has shaped by hand. Its first stretch runs along `squareFrom`,
 * the next one across it, and so on. Every point between the ends holds one stretch in place, so
 * moving a stretch or a shape never adds corners.
 */
type Axis = 'x' | 'y'

/** How far a stretch stays from the shape that the arrow leaves. */
const closest = 8
/** How far an arrow goes before turning, if it leaves a shape in another direction than before. */
const stub = 20

const across = (axis: Axis): Axis => (axis === 'x' ? 'y' : 'x')
const axisOf = (side: Side): Axis => (side === 'left' || side === 'right' ? 'x' : 'y')
const signOf = (side: Side) => (side === 'right' || side === 'bottom' ? 1 : -1)
const directionOf = (a: Point, b: Point): Axis => (Math.abs(a.x - b.x) >= Math.abs(a.y - b.y) ? 'x' : 'y')

/** The corners of a shaped arrow. Null if it can't leave its shapes the right way, so it needs a new route for now. */
export function squarePath(points: readonly Point[], squareFrom: Axis, startSide: Side | null, endSide: Side | null): Point[] | null {
  const count = points.length
  const [start, end] = [points[0]!, points[count - 1]!]
  const axes = points.map((_, i) => (i % 2 === 0 ? squareFrom : across(squareFrom)))
  // Where each stretch lies, measured across its own direction.
  const lines = points.map((point, i) => point[across(axes[i]!)])
  const leavesAside = startSide !== null && axisOf(startSide) !== axes[0]
  const arrivesAside = endSide !== null && axisOf(endSide) !== axes[count - 1]
  if (leavesAside) lines[0] = lines[0]! + signOf(startSide) * stub
  if (arrivesAside) lines[count - 1] = lines[count - 1]! + signOf(endSide) * stub

  /** Which stretch turns first after leaving a shape, and how far out it has to be. */
  const limits: { stretch: number; sign: number; from: number }[] = []
  if (startSide && !leavesAside) limits.push({ stretch: 1, sign: signOf(startSide), from: start[axes[0]!] + signOf(startSide) * closest })
  if (endSide && !arrivesAside) limits.push({ stretch: count - 2, sign: signOf(endSide), from: end[axes[count - 1]!] + signOf(endSide) * closest })
  for (const { stretch, sign, from } of limits) {
    // The first and last stretches go where the ends are.
    if (stretch > 0 && stretch < count - 1) lines[stretch] = sign > 0 ? Math.max(lines[stretch]!, from) : Math.min(lines[stretch]!, from)
  }
  if (limits.some(({ stretch, sign, from }) => (lines[stretch]! - from) * sign < 0)) return null

  const corner = (i: number): Point =>
    axes[i] === 'x' ? { x: lines[i + 1]!, y: lines[i]! } : { x: lines[i]!, y: lines[i + 1]! }
  return simplify([
    start,
    { ...start, [across(axes[0]!)]: lines[0]! },
    ...points.slice(1).map((_, i) => corner(i)),
    { ...end, [across(axes[count - 1]!)]: lines[count - 1]! },
    end
  ])
}

/** Keeps exactly these corners. */
export function shapeAs(corners: readonly Point[]): ElementPatch {
  const stretches = corners.slice(1).map((b, i) => [corners[i]!, b] as const)
  const ends = [corners[0]!, corners.at(-1)!]
  if (stretches.length < 2) return { points: ends, squareFrom: null }
  const middles = stretches.slice(1, -1).map(([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }))
  return { points: [ends[0]!, ...middles, ends[1]!], squareFrom: directionOf(...stretches[0]!) }
}

interface Slide {
  /** Which stretch to move, counting from the start. */
  readonly stretch: number
  /** Where to, across its own direction. */
  readonly to: number
  /** How close to a neighbour it has to be to join it. */
  readonly reach: number
  /** Whether each end is free to set off in another direction. */
  readonly isStartFree: boolean
  readonly isEndFree: boolean
}

/** Moves one stretch sideways. It joins the stretch on either side of a neighbour once they line up. */
export function slideStretch(path: readonly Point[], { stretch, to, reach, isStartFree, isEndFree }: Slide): Point[] {
  const corners = [...path]
  const [a, b] = [corners[stretch]!, corners[stretch + 1]!]
  const axis = across(directionOf(a, b))
  let index = stretch
  /** A point a little way along, where the arrow turns off. */
  const partway = (from: Point, towards: Point): Point => {
    const length = Math.hypot(towards.x - from.x, towards.y - from.y)
    const part = Math.min(stub, length / 4) / (length || 1)
    return { x: from.x + (towards.x - from.x) * part, y: from.y + (towards.y - from.y) * part }
  }
  // The ends stay where they are, so the first and last stretches leave a piece behind.
  const [isFirst, isLast] = [stretch === 0, stretch === path.length - 2]
  if (isLast) corners.splice(corners.length - 1, 0, partway(b, a), partway(b, a))
  if (isFirst) {
    corners.splice(1, 0, partway(a, b), partway(a, b))
    index = 2
  }

  const neighbours = [
    ...(index > 1 || isStartFree ? [corners[index - 1]![axis]] : []),
    ...(index < corners.length - 3 || isEndFree ? [corners[index + 2]![axis]] : [])
  ].sort((m, n) => Math.abs(m - to) - Math.abs(n - to))
  const nearest = neighbours[0]
  const line = nearest !== undefined && Math.abs(nearest - to) <= reach ? nearest : to
  corners[index] = { ...corners[index]!, [axis]: line }
  corners[index + 1] = { ...corners[index + 1]!, [axis]: line }
  // Joining two stretches can leave a third one lined up as well.
  return simplify(simplify(corners))
}
