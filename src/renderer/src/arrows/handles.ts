import { closestOnSegment, type Point } from '../scene/geometry'
import type { ElementId, ElementPatch, SceneElement } from '../scene/model'
import type { Snap } from './attach'
import { solveArrow } from './solve'
import { simplify } from './routing'
import { shapeAs, slideStretch } from './square'

/**
 * What the user can grab on a selected arrow. A `segment` handle adds a bend. On a square-cornered
 * arrow it slides a whole stretch sideways instead.
 */
export type ArrowHandle = { readonly at: Point } & (
  | { readonly type: 'end'; readonly index: number }
  | { readonly type: 'bend'; readonly index: number }
  | { readonly type: 'segment'; readonly insertAt: number }
  | {
      readonly type: 'slide'
      /** The direction it moves in. */
      readonly axis: 'x' | 'y'
      readonly stretch: number
      /** The whole stretch, if all of it can be grabbed. The others still move the arrow. */
      readonly line: readonly [Point, Point] | null
    }
)

const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

type Lookup = (id: ElementId) => SceneElement | undefined

export function handlesOf(arrow: SceneElement, zoom: number): ArrowHandle[] {
  const { points, path, route } = arrow
  const last = points.length - 1
  const ends: ArrowHandle[] = [0, last].map((index) => ({ type: 'end', index, at: points[index]! }))
  const minimum = 28 / zoom

  if (route !== 'elbow') {
    const bends = points.slice(1, -1).map((at, i): ArrowHandle => ({ type: 'bend', index: i + 1, at }))
    const middles = points.slice(1).flatMap((point, i): ArrowHandle[] => {
      if (distance(points[i]!, point) < minimum) return []
      // On a curve, the handle belongs halfway along that stretch of the curve itself.
      const perCurve = (path.length - 1) / last
      const at = route === 'curved' ? path[Math.round((i + 0.5) * perCurve)]! : midpoint(points[i]!, point)
      return [{ type: 'segment', insertAt: i + 1, at }]
    })
    return [...middles, ...bends, ...ends]
  }

  const stretches = path.slice(1).map((b, i) => [path[i]!, b] as const)
  const slides = stretches.flatMap((line, stretch): ArrowHandle[] => {
    const [a, b] = line
    const isInner = stretch > 0 && stretch < stretches.length - 1
    // Even short stretches between two corners need one, or they could never be flattened.
    if (isInner ? distance(a, b) < 6 / zoom : stretches.length > 2 || distance(a, b) < minimum) return []
    const axis = Math.abs(a.x - b.x) < 0.01 ? 'x' : 'y'
    return [{ type: 'slide', axis, at: midpoint(a, b), stretch, line: isInner ? line : null }]
  })
  return [...slides, ...ends]
}

/** The change made by dragging a handle to a point. Stretches closer than `reach` to lining up are joined. */
export function dragHandle(arrow: SceneElement, handle: ArrowHandle, to: Point, snap: Snap | null, reach = 0): ElementPatch {
  const { points } = arrow
  switch (handle.type) {
    case 'end': {
      const attachment = snap?.attachment ?? null
      const moved = points.with(handle.index, snap?.point ?? to)
      return { points: moved, [handle.index === 0 ? 'startAttachment' : 'endAttachment']: attachment }
    }
    case 'bend':
      return { points: points.with(handle.index, to), squareFrom: null }
    case 'segment':
      return { points: points.toSpliced(handle.insertAt, 0, to), squareFrom: null }
    case 'slide': {
      const { stretch, axis } = handle
      const [isStartFree, isEndFree] = [!arrow.startAttachment, !arrow.endAttachment]
      return shapeAs(slideStretch(arrow.path, { stretch, to: to[axis], reach, isStartFree, isEndFree }))
    }
  }
}

/** Takes out a stretch by lining it up with the closer of its neighbours. */
export function removeStretch(arrow: SceneElement, { stretch, axis, at }: ArrowHandle & { type: 'slide' }): ElementPatch {
  const { path, points } = arrow
  const neighbours = [stretch > 1 ? path[stretch - 1] : undefined, stretch < path.length - 3 ? path[stretch + 2] : undefined]
    .filter((corner) => corner !== undefined)
    .sort((a, b) => Math.abs(a[axis] - at[axis]) - Math.abs(b[axis] - at[axis]))
  // With nothing to line up with, the arrow finds its own way again.
  if (!neighbours[0]) return { points: [points[0]!, points.at(-1)!], squareFrom: null }
  return shapeAs(slideStretch(path, { stretch, to: neighbours[0][axis], reach: 0, isStartFree: false, isEndFree: false }))
}

/** Drops bends that no longer change anything, so arrows straighten out when dragged straight. */
export function tidyBends(arrow: SceneElement, lookup: Lookup, zoom: number): ElementPatch {
  if (arrow.route === 'elbow' && arrow.squareFrom) {
    const free = { ...arrow, points: [arrow.points[0]!, arrow.points.at(-1)!], squareFrom: null }
    const isAsBefore = sameLine(solveArrow(free, lookup).path!, solveArrow(arrow, lookup).path!, 5 / zoom)
    const { points, squareFrom } = isAsBefore ? free : arrow
    return { points, squareFrom }
  }
  let current = arrow
  for (let i = current.points.length - 2; i > 0; i--) {
    const { points } = current
    const without = { ...current, points: points.toSpliced(i, 1) }
    const isStraight = distance(points[i]!, closestOnSegment(points[i]!, points[i - 1]!, points[i + 1]!)) < 5 / zoom
    const isRedundant =
      current.route === 'elbow'
        ? sameLine(solveArrow(without, lookup).path!, solveArrow(current, lookup).path!, 5 / zoom)
        : isStraight
    if (isRedundant) current = without
  }
  return { points: current.points, squareFrom: null }
}

function sameLine(a: readonly Point[], b: readonly Point[], tolerance: number): boolean {
  const [p, q] = [simplify(a), simplify(b)]
  return p.length === q.length && p.every((point, i) => distance(point, q[i]!) < tolerance)
}

/** Turns a point so that the line from `origin` runs at a multiple of 45 degrees. */
export function constrainAngle(origin: Point, point: Point): Point {
  const step = Math.PI / 4
  const angle = Math.round(Math.atan2(point.y - origin.y, point.x - origin.x) / step) * step
  const length = distance(origin, point)
  return { x: origin.x + Math.cos(angle) * length, y: origin.y + Math.sin(angle) * length }
}
