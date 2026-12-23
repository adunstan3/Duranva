import { movePatches } from '../editor/transform'
import type { Point } from '../scene/geometry'
import type { ElementId, ElementPatch, Scene, SceneElement } from '../scene/model'
import { outlineOf } from '../scene/outline'
import { isHidden } from '../scene/tree'
import { attachedPoint, attachmentAt, type Snap } from './attach'
import { completePatches, solveArrow } from './solve'

/**
 * Helps arrows come out completely straight. A step of a few pixels in an arrow is nearly always
 * an accident, so shapes and arrow ends jump to where there isn't one.
 */

const axes = ['y', 'x'] as const
type Axis = (typeof axes)[number]
const across = (axis: Axis): Axis => (axis === 'x' ? 'y' : 'x')
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Whether an arrow runs exactly along or straight up and down, in one stretch. */
function isLevel({ path, points, route }: SceneElement, axis: Axis): boolean {
  if (route === 'elbow' ? path.length !== 2 : points.length !== 2) return false
  return Math.abs(points[0]![axis] - points.at(-1)![axis]) < 0.01
}

/** How much further shapes have to move for an arrow between them and something else to be straight. */
export function straighteningNudge(
  scene: Scene,
  moving: readonly SceneElement[],
  delta: Point,
  reach: number
): Partial<Point> {
  const ids = new Set(moving.map((e) => e.id))
  const result: { x?: number; y?: number } = {}
  for (const id of scene.order) {
    const arrow = scene.elements[id]!
    if (arrow.kind !== 'arrow' || ids.has(id) || isHidden(scene, id)) continue
    const [start, end] = [arrow.startAttachment, arrow.endAttachment].map((a) => {
      const target = a && scene.elements[a.id]
      return target && ids.has(a.id) ? attachedPoint(target, a) : null
    })
    // An arrow between two shapes that move together stays as it is.
    if (!start === !end) continue
    const [mine, fixed] = start ? [start, arrow.points.at(-1)!] : [end!, arrow.points[0]!]
    for (const axis of axes) {
      const nudge = fixed[axis] - (mine[axis] + delta[axis])
      if (Math.abs(nudge) > reach || Math.abs(nudge) >= Math.abs(result[axis] ?? Infinity)) continue
      const patch = completePatches(scene, movePatches(moving, { ...delta, [axis]: delta[axis] + nudge }))[id]
      if (isLevel({ ...arrow, ...patch }, axis)) result[axis] = nudge
    }
  }
  return result
}

/** Where the edge of a shape crosses a horizontal (`y`) or vertical (`x`) line. */
function crossings(target: SceneElement, axis: Axis, at: number): Point[] {
  const other = across(axis)
  const outline = outlineOf(target)
  return outline.flatMap((a, i) => {
    const b = outline[(i + 1) % outline.length]!
    if (a[axis] === b[axis]) return []
    const t = (at - a[axis]) / (b[axis] - a[axis])
    return t >= 0 && t <= 1 ? [{ [axis]: at, [other]: a[other] + t * (b[other] - a[other]) } as unknown as Point] : []
  })
}

export interface StraightEnd {
  readonly point: Point
  readonly snap: Snap | null
}

/**
 * Where to put a dragged arrow end so that the arrow is straight, if that's close by. `withEnd`
 * makes the change to the arrow for a point.
 */
export function straightEnd(
  arrow: SceneElement,
  isStart: boolean,
  to: Point,
  snap: Snap | null,
  reach: number,
  lookup: (id: ElementId) => SceneElement | undefined,
  withEnd: (point: Point, snap: Snap | null) => ElementPatch
): StraightEnd | null {
  const fixed = arrow.points.at(isStart ? -1 : 0)!
  const options = axes
    .map((axis) => ({ axis, away: Math.min(Math.abs(to[axis] - fixed[axis]), snap ? Math.abs(snap.point[axis] - fixed[axis]) : Infinity) }))
    .filter(({ away }) => away <= reach)
    .sort((a, b) => a.away - b.away)
  for (const { axis } of options) {
    const points = snap ? crossings(snap.target, axis, fixed[axis]).sort((a, b) => distance(a, to) - distance(b, to)) : [{ ...to, [axis]: fixed[axis] }]
    for (const point of points) {
      const stuck = snap && { ...snap, point, attachment: attachmentAt(snap.target, point) }
      const changed = { ...arrow, ...withEnd(point, stuck) }
      const solved = { ...changed, ...solveArrow(changed, lookup) }
      if (isLevel(solved, axis)) return { point, snap: stuck }
    }
  }
  return null
}
