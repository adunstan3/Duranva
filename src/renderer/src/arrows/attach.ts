import { boundsOf, centreOf, closestOnSegment, rotatePoint, type Point } from '../scene/geometry'
import type { Attachment, ElementId, SceneElement } from '../scene/model'
import { isOpenLine, outlineOf } from '../scene/outline'
import type { Side } from './routing'

export const canAttachTo = ({ kind }: SceneElement) => kind !== 'arrow' && kind !== 'group'

/** Where an attached end is now. The fractions keep it in place as the shape moves or changes size. */
export const attachedPoint = (target: SceneElement, { x, y }: Attachment): Point =>
  rotatePoint({ x: target.x + x * target.width, y: target.y + y * target.height }, centreOf(target), target.rotation)

/** Holds on to a point of a shape. */
export function attachmentAt(target: SceneElement, point: Point): Attachment {
  const { x, y } = rotatePoint(point, centreOf(target), -target.rotation)
  return { id: target.id, x: (x - target.x) / target.width, y: (y - target.y) / target.height }
}

/** The side of the shape that an attachment faces, as seen on the canvas. */
export function sideOf({ x, y }: Attachment, { rotation }: SceneElement): Side {
  const { x: dx, y: dy } = rotatePoint({ x: x - 0.5, y: y - 0.5 }, { x: 0, y: 0 }, rotation)
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right'
  return dy < 0 ? 'top' : 'bottom'
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function closestOnOutline(outline: readonly Point[], point: Point): Point {
  let best = outline[0]!
  outline.forEach((corner, i) => {
    const candidate = closestOnSegment(point, corner, outline[(i + 1) % outline.length]!)
    if (distance(candidate, point) < distance(best, point)) best = candidate
  })
  return best
}

/** The middle of each side: the points arrows jump to. */
export function anchorsOf(element: SceneElement): Point[] {
  const { x, y, width, height } = element
  const [cx, cy] = [x + width / 2, y + height / 2]
  // Approaching from outside lands on the real edge, even for shapes that don't fill their box.
  const outline = outlineOf({ ...element, rotation: 0 })
  const hit = (axis: 'x' | 'y', at: number, pick: 'min' | 'max'): number => {
    const other = axis === 'x' ? 'y' : 'x'
    const crossings = outline.flatMap((a, i) => {
      const b = outline[(i + 1) % outline.length]!
      if (a[axis] === b[axis]) return Math.abs(a[axis] - at) < 0.01 ? [a[other], b[other]] : []
      const t = (at - a[axis]) / (b[axis] - a[axis])
      return t >= 0 && t <= 1 ? [a[other] + t * (b[other] - a[other])] : []
    })
    return Math[pick](...crossings)
  }
  return [
    { x: cx, y: hit('x', cx, 'min') },
    { x: hit('y', cy, 'max'), y: cy },
    { x: cx, y: hit('x', cx, 'max') },
    { x: hit('y', cy, 'min'), y: cy }
  ]
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => rotatePoint(p, centreOf(element), element.rotation))
}

function contains(outline: readonly Point[], point: Point): boolean {
  let inside = false
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  })
  return inside
}

/** Keeps an end on the edge of a shape that became another kind. The middle of a side stays the middle of that side. */
export function attachmentOnNewShape(attachment: Attachment, before: SceneElement, after: SceneElement): Attachment {
  const side = anchorsOf(before).findIndex((anchor) => distance(anchor, attachedPoint(before, attachment)) < 0.5)
  return attachmentAt(after, anchorsOf(after)[side] ?? closestOnOutline(outlineOf(after), attachedPoint(after, attachment)))
}

export interface Snap {
  readonly target: SceneElement
  readonly point: Point
  readonly attachment: Attachment
}

const reach = 14
const anchorReach = 18
/** Inside a shape bigger than this on screen, arrows only stick near its edge. */
const bigShape = 240

/** Finds the shape an arrow end should stick to. Distances are in screen pixels. */
export function findSnap(elements: readonly SceneElement[], point: Point, zoom: number, exclude?: ElementId): Snap | null {
  for (const target of elements.toReversed()) {
    if (!canAttachTo(target) || isOpenLine(target) || target.id === exclude || target.width <= 0 || target.height <= 0) continue
    const margin = reach / zoom
    const box = boundsOf(target)
    if (
      point.x < box.x - margin ||
      point.x > box.x + box.width + margin ||
      point.y < box.y - margin ||
      point.y > box.y + box.height + margin
    ) {
      continue
    }
    const outline = outlineOf(target)
    const edge = closestOnOutline(outline, point)
    const isSmall = Math.min(target.width, target.height) * zoom < bigShape
    if (distance(edge, point) > margin && !(isSmall && contains(outline, point))) continue

    const anchors = anchorsOf(target)
    const anchor = anchors.reduce<Point | null>((a, b) => (!a || distance(b, point) < distance(a, point) ? b : a), null)
    // Dropped deep inside a small shape, there's no meaningful edge, so use the nearest side.
    const isDeep = distance(edge, point) > margin
    const chosen = anchor && (isDeep || distance(anchor, point) <= anchorReach / zoom) ? anchor : edge
    return {
      target,
      point: chosen,
      attachment: attachmentAt(target, chosen)
    }
  }
  return null
}
