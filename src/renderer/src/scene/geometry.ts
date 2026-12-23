import type { Point } from './model'

export type { Point }

export interface Bounds extends Point {
  readonly width: number
  readonly height: number
}

export const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const
export type Handle = (typeof handles)[number]

export const minimumSize = 1

export function unionBounds(items: readonly Bounds[]): Bounds | null {
  if (items.length === 0) return null
  const x = Math.min(...items.map((b) => b.x))
  const y = Math.min(...items.map((b) => b.y))
  const right = Math.max(...items.map((b) => b.x + b.width))
  const bottom = Math.max(...items.map((b) => b.y + b.height))
  return { x, y, width: right - x, height: bottom - y }
}

export function boundsOfPoints(points: readonly Point[]): Bounds {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

export function closestOnSegment(point: Point, a: Point, b: Point): Point {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const squared = dx * dx + dy * dy
  const t = squared === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / squared))
  return { x: a.x + dx * t, y: a.y + dy * t }
}

export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
}

/** The box dragged out between two points. `square` makes both sides match the longer one. */
export function boundsFromDrag(from: Point, to: Point, square = false): Bounds {
  let dx = to.x - from.x
  let dy = to.y - from.y
  if (square) {
    const side = Math.max(Math.abs(dx), Math.abs(dy))
    dx = dx < 0 ? -side : side
    dy = dy < 0 ? -side : side
  }
  return {
    x: Math.min(from.x, from.x + dx),
    y: Math.min(from.y, from.y + dy),
    width: Math.abs(dx),
    height: Math.abs(dy)
  }
}

/** Drags one handle of a box while the opposite side stays put. */
export function resizeBounds(start: Bounds, handle: Handle, delta: Point, keepAspect = false): Bounds {
  const west = handle.includes('w')
  const east = handle.includes('e')
  const north = handle.includes('n')
  const south = handle.includes('s')

  let width = Math.max(minimumSize, start.width + (east ? delta.x : west ? -delta.x : 0))
  let height = Math.max(minimumSize, start.height + (south ? delta.y : north ? -delta.y : 0))

  if (keepAspect && start.width > 0 && start.height > 0) {
    const scaleX = width / start.width
    const scaleY = height / start.height
    const isCorner = (west || east) && (north || south)
    const smallest = Math.max(minimumSize / start.width, minimumSize / start.height)
    const scale = Math.max(smallest, isCorner ? Math.max(scaleX, scaleY) : west || east ? scaleX : scaleY)
    width = start.width * scale
    height = start.height * scale
  }

  // An axis the handle doesn't control only changes with a locked aspect ratio: grow it from the centre.
  const x = west ? start.x + start.width - width : east ? start.x : start.x + (start.width - width) / 2
  const y = north ? start.y + start.height - height : south ? start.y : start.y + (start.height - height) / 2
  return { x, y, width, height }
}

/** Moves and scales a box in the same way that `from` becomes `to`. */
export function mapBounds(item: Bounds, from: Bounds, to: Bounds): Bounds {
  // Straight arrows can make a box with no width or no height.
  const scaleX = from.width > 0 ? to.width / from.width : 1
  const scaleY = from.height > 0 ? to.height / from.height : 1
  return {
    x: to.x + (item.x - from.x) * scaleX,
    y: to.y + (item.y - from.y) * scaleY,
    width: item.width * scaleX,
    height: item.height * scaleY
  }
}
