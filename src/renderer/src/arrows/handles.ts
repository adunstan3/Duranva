import { closestOnSegment, type Point } from '../scene/geometry'
import type { ElementId, ElementPatch, SceneElement } from '../scene/model'
import type { Snap } from './attach'
import { legsOf, solveArrow } from './solve'
import { simplify } from './routing'

/**
 * What the user can grab on a selected arrow. A `segment` handle adds a bend. On a square-cornered
 * arrow it slides a whole stretch sideways instead.
 */
export type ArrowHandle = { readonly at: Point } & (
  | { readonly type: 'end'; readonly index: number }
  | { readonly type: 'bend'; readonly index: number }
  | { readonly type: 'segment'; readonly insertAt: number }
  | { readonly type: 'slide'; readonly axis: 'x' | 'y'; readonly insertAt: number; readonly bend: number | null }
)

const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const isOn = (point: Point, a: Point, b: Point) => distance(point, closestOnSegment(point, a, b)) < 0.1

type Lookup = (id: ElementId) => SceneElement | undefined

export function handlesOf(arrow: SceneElement, lookup: Lookup, zoom: number): ArrowHandle[] {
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

  const legs = legsOf(arrow, lookup)
  const segments = path.slice(1).map((b, i) => [path[i]!, b] as const)
  const slides = segments.flatMap(([a, b], i): ArrowHandle[] => {
    const isInner = i > 0 && i < segments.length - 1
    if ((!isInner && segments.length > 2) || distance(a, b) < minimum) return []
    const at = midpoint(a, b)
    const leg = legs.findIndex((points) => points.slice(1).some((q, j) => isOn(at, points[j]!, q)))
    const bend = points.findIndex((p, j) => j > 0 && j < last && isOn(p, a, b))
    const axis = Math.abs(a.x - b.x) < 0.01 ? 'x' : 'y'
    return [{ type: 'slide', axis, at, insertAt: Math.max(0, leg) + 1, bend: bend < 0 ? null : bend }]
  })
  return [...slides, ...ends]
}

/** The change made by dragging a handle to a point. */
export function dragHandle(arrow: SceneElement, handle: ArrowHandle, to: Point, snap: Snap | null): ElementPatch {
  const { points } = arrow
  switch (handle.type) {
    case 'end': {
      const attachment = snap?.attachment ?? null
      const moved = points.with(handle.index, snap?.point ?? to)
      return { points: moved, [handle.index === 0 ? 'startAttachment' : 'endAttachment']: attachment }
    }
    case 'bend':
      return { points: points.with(handle.index, to) }
    case 'segment':
      return { points: points.toSpliced(handle.insertAt, 0, to) }
    case 'slide': {
      if (handle.bend !== null) {
        const bend = points[handle.bend]!
        return { points: points.with(handle.bend, { ...bend, [handle.axis]: to[handle.axis] }) }
      }
      return { points: points.toSpliced(handle.insertAt, 0, { ...handle.at, [handle.axis]: to[handle.axis] }) }
    }
  }
}

/** Drops bends that no longer change anything, so arrows straighten out when dragged straight. */
export function tidyBends(arrow: SceneElement, lookup: Lookup, zoom: number): ElementPatch {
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
  return { points: current.points }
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
