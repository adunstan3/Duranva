import type { Bounds, Point } from '../scene/geometry'

/** Which way an arrow leaves the side of a shape. */
export type Side = 'left' | 'right' | 'top' | 'bottom'

const directions = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 }
] as const
const outward: Record<Side, number> = { right: 0, bottom: 1, left: 2, top: 3 }

/** How far an arrow keeps away from the shapes it joins. */
const clearance = 20
/** A corner costs far more than distance, so the tidiest path wins. */
const cornerCost = 10_000

const near = (a: number, b: number) => Math.abs(a - b) < 0.01
const samePoint = (a: Point, b: Point) => near(a.x, b.x) && near(a.y, b.y)

/** Whether a horizontal or vertical line passes through the inside of a box. */
function crosses(a: Point, b: Point, box: Bounds): boolean {
  const e = 0.01
  return (
    Math.max(a.x, b.x) > box.x + e &&
    Math.min(a.x, b.x) < box.x + box.width - e &&
    Math.max(a.y, b.y) > box.y + e &&
    Math.min(a.y, b.y) < box.y + box.height - e
  )
}

/** Removes repeated points and points in the middle of a straight run. */
export function simplify(points: readonly Point[]): Point[] {
  const result: Point[] = []
  for (const point of points) {
    if (result.length && samePoint(result.at(-1)!, point)) continue
    const [a, b] = result.slice(-2)
    if (a && b && ((near(a.x, b.x) && near(b.x, point.x)) || (near(a.y, b.y) && near(b.y, point.y)))) result.pop()
    result.push(point)
  }
  return result
}

interface Leg {
  from: Point
  to: Point
  /** The direction to set off in, or null for any. */
  startDirection: number | null
  /** The direction to arrive in, or null for any. */
  endDirection: number | null
}

/** Finds the path with the fewest corners along a small grid of useful lines. */
function findPath({ from, to, startDirection, endDirection }: Leg, obstacles: readonly Bounds[]): Point[] | null {
  const lines = (a: number, b: number, start: 'x' | 'y', size: 'width' | 'height') => {
    const all = [a, b, (a + b) / 2, a - clearance, a + clearance, b - clearance, b + clearance]
    for (const box of obstacles) all.push(box[start] - clearance, box[start] + box[size] + clearance)
    return [...new Set(all.map((n) => Math.round(n * 1000) / 1000))].sort((m, n) => m - n)
  }
  const xs = lines(from.x, to.x, 'x', 'width')
  const ys = lines(from.y, to.y, 'y', 'height')
  const closest = (list: number[], value: number) =>
    list.reduce((best, n, i) => (Math.abs(n - value) < Math.abs(list[best]! - value) ? i : best), 0)
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }

  const width = xs.length
  const key = (x: number, y: number, direction: number) => (y * width + x) * 4 + direction
  const best = new Map<number, { cost: number; previous: number | null; done: boolean }>()
  const start = { x: closest(xs, from.x), y: closest(ys, from.y) }
  const goal = { x: closest(xs, to.x), y: closest(ys, to.y) }
  for (let d = 0; d < 4; d++) {
    if (startDirection === null || startDirection === d) best.set(key(start.x, start.y, d), { cost: 0, previous: null, done: false })
  }

  for (;;) {
    let currentKey = -1
    let current: { cost: number; previous: number | null; done: boolean } | undefined
    for (const [k, node] of best) {
      if (!node.done && (!current || node.cost < current.cost)) [currentKey, current] = [k, node]
    }
    if (!current) return null
    current.done = true
    const direction = currentKey % 4
    const cell = Math.floor(currentKey / 4)
    const [x, y] = [cell % width, Math.floor(cell / width)]

    if (x === goal.x && y === goal.y && (endDirection === null || endDirection === direction)) {
      const path: Point[] = []
      for (let k: number | null = currentKey; k !== null; k = best.get(k)!.previous) {
        const c = Math.floor(k / 4)
        path.unshift({ x: xs[c % width]!, y: ys[Math.floor(c / width)]! })
      }
      return simplify([from, ...path.slice(1, -1), to])
    }

    const here = { x: xs[x]!, y: ys[y]! }
    for (let next = 0; next < 4; next++) {
      if (next === (direction + 2) % 4) continue
      // Set off in the chosen direction before turning.
      if (current.previous === null && next !== direction) continue
      const step = directions[next]!
      const [nx, ny] = [x + step.x, y + step.y]
      if (nx < 0 || ny < 0 || nx >= width || ny >= ys.length) continue
      const there = { x: xs[nx]!, y: ys[ny]! }
      if (obstacles.some((box) => crosses(here, there, box))) continue
      const length = Math.abs(there.x - here.x) + Math.abs(there.y - here.y)
      // Among equally tidy paths, prefer the one that turns halfway.
      const isCentral = step.x === 0 ? near(here.x, middle.x) : near(here.y, middle.y)
      const cost = current.cost + length * (isCentral ? 0.99 : 1) + (next === direction ? 0 : cornerCost)
      const k = key(nx, ny, next)
      const known = best.get(k)
      if (!known || (!known.done && cost < known.cost)) best.set(k, { cost, previous: currentKey, done: false })
    }
  }
}

/** One square-cornered path per pair of points, passing exactly through every point. */
export function elbowLegs(
  points: readonly Point[],
  startSide: Side | null,
  endSide: Side | null,
  obstacles: readonly Bounds[]
): Point[][] {
  const legs: Point[][] = []
  let direction = startSide ? outward[startSide] : null
  for (let i = 0; i < points.length - 1; i++) {
    const isLast = i === points.length - 2
    const leg: Leg = {
      from: points[i]!,
      to: points[i + 1]!,
      startDirection: direction,
      endDirection: isLast && endSide ? (outward[endSide] + 2) % 4 : null
    }
    const path =
      findPath(leg, obstacles) ??
      findPath(leg, []) ??
      findPath({ ...leg, startDirection: null }, []) ?? [leg.from, leg.to]
    legs.push(path)
    const [a, b] = path.slice(-2)
    if (a && b && !samePoint(a, b)) {
      direction = near(a.y, b.y) ? (b.x > a.x ? 0 : 2) : b.y > a.y ? 1 : 3
    }
  }
  return legs
}

const samplesPerCurve = 24

/** A smooth curve through every point, leaving and arriving square to the shapes it joins. */
export function curve(points: readonly Point[], startSide: Side | null, endSide: Side | null): Point[] {
  const result: Point[] = [points[0]!]
  const tangentAt = (i: number): Point => {
    const previous = points[Math.max(0, i - 1)]!
    const next = points[Math.min(points.length - 1, i + 1)]!
    const length = Math.hypot(next.x - previous.x, next.y - previous.y) || 1
    if (i === 0 && startSide) return directions[outward[startSide]]!
    if (i === points.length - 1 && endSide) return directions[(outward[endSide] + 2) % 4]!
    return { x: (next.x - previous.x) / length, y: (next.y - previous.y) / length }
  }
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i]!, points[i + 1]!]
    const reach = Math.hypot(b.x - a.x, b.y - a.y) * 0.4
    const [ta, tb] = [tangentAt(i), tangentAt(i + 1)]
    const c1 = { x: a.x + ta.x * reach, y: a.y + ta.y * reach }
    const c2 = { x: b.x - tb.x * reach, y: b.y - tb.y * reach }
    for (let s = 1; s <= samplesPerCurve; s++) {
      const t = s / samplesPerCurve
      const u = 1 - t
      const mix = (k: 'x' | 'y') => u ** 3 * a[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * b[k]
      result.push({ x: mix('x'), y: mix('y') })
    }
  }
  return result
}
