import type { Point } from '../scene/model'

/** One piece of a path, with every curve turned into a cubic one. */
export type Segment =
  | { readonly type: 'M' | 'L'; readonly points: readonly [Point] }
  | { readonly type: 'C'; readonly points: readonly [Point, Point, Point] }
  | { readonly type: 'Z'; readonly points: readonly [] }

const sizes: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }

/** An SVG arc as smooth curves. Follows the steps in the SVG standard's appendix on arcs. */
function arc(from: Point, to: Point, radiusX: number, radiusY: number, turn: number, large: boolean, sweep: boolean): [Point, Point, Point][] {
  let [rx, ry] = [Math.abs(radiusX), Math.abs(radiusY)]
  if (rx === 0 || ry === 0 || (from.x === to.x && from.y === to.y)) return [[from, to, to]]
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
  const [dx, dy] = [(from.x - to.x) / 2, (from.y - to.y) / 2]
  const [x, y] = [cos * dx + sin * dy, cos * dy - sin * dx]
  const excess = (x / rx) ** 2 + (y / ry) ** 2
  if (excess > 1) [rx, ry] = [rx * Math.sqrt(excess), ry * Math.sqrt(excess)]
  const inside = (rx * ry) ** 2 - (rx * y) ** 2 - (ry * x) ** 2
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, inside) / ((rx * y) ** 2 + (ry * x) ** 2))
  const [cx, cy] = [(factor * rx * y) / ry, (-factor * ry * x) / rx]
  const start = Math.atan2((y - cy) / ry, (x - cx) / rx)
  let span = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - start
  if (sweep && span < 0) span += 2 * Math.PI
  if (!sweep && span > 0) span -= 2 * Math.PI
  const middle = { x: cos * cx - sin * cy + (from.x + to.x) / 2, y: sin * cx + cos * cy + (from.y + to.y) / 2 }
  const at = (u: number, v: number): Point => ({ x: middle.x + cos * rx * u - sin * ry * v, y: middle.y + sin * rx * u + cos * ry * v })
  const count = Math.max(1, Math.ceil(Math.abs(span) / (Math.PI / 2) - 1e-6))
  const step = span / count
  const handle = (4 / 3) * Math.tan(step / 4)
  return Array.from({ length: count }, (_, i) => {
    const [a, b] = [start + step * i, start + step * (i + 1)]
    return [
      at(Math.cos(a) - handle * Math.sin(a), Math.sin(a) + handle * Math.cos(a)),
      at(Math.cos(b) + handle * Math.sin(b), Math.sin(b) - handle * Math.cos(b)),
      i === count - 1 ? to : at(Math.cos(b), Math.sin(b))
    ]
  })
}

/** Reads the numbers after a command. The flags of an arc may be written without spaces around them. */
function readNumbers(text: string, isArc: boolean): number[] {
  const numbers: number[] = []
  let rest = text
  for (;;) {
    rest = rest.replace(/^[\s,]+/, '')
    const isFlag = isArc && [3, 4].includes(numbers.length % 7)
    const match = isFlag ? /^[01]/.exec(rest) : /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i.exec(rest)
    if (!match) return numbers
    numbers.push(Number(match[0]))
    rest = rest.slice(match[0].length)
  }
}

/** Reads the `d` of an SVG path. Stops at the first mistake, as browsers do. */
export function readPath(d: string): Segment[] {
  const segments: Segment[] = []
  let current: Point = { x: 0, y: 0 }
  let start = current
  let cubicHandle: Point | null = null
  let quadHandle: Point | null = null

  for (const [, letter, text] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
    let command = letter!.toUpperCase()
    const isRelative = letter !== command
    const size = sizes[command]!
    if (segments.length === 0 && command !== 'M') return []
    if (command === 'Z') {
      segments.push({ type: 'Z', points: [] })
      current = start
      cubicHandle = quadHandle = null
      continue
    }
    const numbers = readNumbers(text!, command === 'A')
    for (let i = 0; i + size <= numbers.length; i += size) {
      const n = numbers.slice(i, i + size)
      const base = isRelative ? current : { x: 0, y: 0 }
      const point = (at: number): Point => ({ x: base.x + n[at]!, y: base.y + n[at + 1]! })
      const mirrored = (handle: Point | null): Point => (handle ? { x: 2 * current.x - handle.x, y: 2 * current.y - handle.y } : current)
      const curve = (a: Point, b: Point, end: Point) => {
        segments.push({ type: 'C', points: [a, b, end] })
        current = end
      }
      const quadratic = (handle: Point, end: Point) => {
        const towards = (p: Point) => ({ x: p.x + (2 / 3) * (handle.x - p.x), y: p.y + (2 / 3) * (handle.y - p.y) })
        curve(towards(current), towards(end), end)
        quadHandle = handle
      }
      const line = (type: 'M' | 'L', end: Point) => {
        segments.push({ type, points: [end] })
        current = end
      }
      const [lastCubic, lastQuad] = [cubicHandle, quadHandle]
      cubicHandle = quadHandle = null
      if (command === 'M') {
        line('M', point(0))
        start = current
        // More points after a move are lines.
        command = 'L'
      } else if (command === 'L') line('L', point(0))
      else if (command === 'H') line('L', { x: base.x + n[0]!, y: current.y })
      else if (command === 'V') line('L', { x: current.x, y: base.y + n[0]! })
      else if (command === 'C') {
        cubicHandle = point(2)
        curve(point(0), cubicHandle, point(4))
      } else if (command === 'S') {
        const first = mirrored(lastCubic)
        cubicHandle = point(0)
        curve(first, cubicHandle, point(2))
      } else if (command === 'Q') quadratic(point(0), point(2))
      else if (command === 'T') quadratic(mirrored(lastQuad), point(0))
      else if (command === 'A') {
        for (const [a, b, end] of arc(current, point(5), n[0]!, n[1]!, n[2]!, n[3] === 1, n[4] === 1)) curve(a, b, end)
      }
    }
  }
  return segments
}

/** The smallest box around a path, measured along its curves. */
export function boundsOfPath(segments: readonly Segment[]): { x: number; y: number; width: number; height: number } {
  let current: Point = { x: 0, y: 0 }
  const xs: number[] = []
  const ys: number[] = []
  const add = (p: Point) => {
    xs.push(p.x)
    ys.push(p.y)
  }
  for (const { type, points } of segments) {
    if (type === 'Z') continue
    if (type === 'C') {
      const [a, b, end] = points
      for (let i = 1; i < 32; i++) {
        const t = i / 32
        const s = 1 - t
        const mix = (key: 'x' | 'y') => s ** 3 * current[key] + 3 * s * s * t * a[key] + 3 * s * t * t * b[key] + t ** 3 * end[key]
        add({ x: mix('x'), y: mix('y') })
      }
    }
    current = points.at(-1)!
    add(current)
  }
  if (xs.length === 0) return { x: 0, y: 0, width: 0, height: 0 }
  const min = (values: number[]) => values.reduce((a, b) => Math.min(a, b))
  const max = (values: number[]) => values.reduce((a, b) => Math.max(a, b))
  const [x, y] = [min(xs), min(ys)]
  return { x, y, width: max(xs) - x, height: max(ys) - y }
}
