import type { Point } from '../scene/geometry'
import { drawLink } from './links'
import type { ArrowHead, SceneElement } from '../scene/model'

const cornerRadius = 8

const lengthOf = (path: readonly Point[]) =>
  path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i]!.x, p.y - path[i]!.y), 0)

/** Shortens a path from its start by a distance measured along it. */
function trimStart(path: readonly Point[], amount: number): Point[] {
  const points = [...path]
  while (points.length > 1 && amount > 0) {
    const [a, b] = [points[0]!, points[1]!]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length > amount) {
      points[0] = { x: a.x + ((b.x - a.x) * amount) / length, y: a.y + ((b.y - a.y) * amount) / length }
      break
    }
    if (points.length === 2) break
    points.shift()
    amount -= length
  }
  return points
}

/** The point halfway along an arrow, where its label goes. */
export function middleOf(path: readonly Point[]): Point {
  return trimStart(path, lengthOf(path) / 2)[0] ?? { x: 0, y: 0 }
}

function lineThrough(path: readonly Point[], rounded: boolean): string {
  const [first, ...rest] = path
  if (!first) return ''
  let d = `M${first.x} ${first.y}`
  rest.forEach((point, i) => {
    const next = rest[i + 1]
    if (!rounded || !next) {
      d += `L${point.x} ${point.y}`
      return
    }
    const previous = path[i]!
    const before = Math.hypot(point.x - previous.x, point.y - previous.y) || 1
    const after = Math.hypot(next.x - point.x, next.y - point.y) || 1
    const r = Math.min(cornerRadius, before / 2, after / 2)
    const [a, b] = [r / before, r / after]
    d += `L${point.x - (point.x - previous.x) * a} ${point.y - (point.y - previous.y) * a}`
    d += `Q${point.x} ${point.y} ${point.x + (next.x - point.x) * b} ${point.y + (next.y - point.y) * b}`
  })
  return d
}

export interface HeadDrawing {
  readonly d: string
  readonly filled: boolean
}

/** `from` is a point behind the tip that gives the direction. */
function drawHead(head: ArrowHead, tip: Point, from: Point, size: number): HeadDrawing | null {
  const length = Math.hypot(tip.x - from.x, tip.y - from.y) || 1
  const [ux, uy] = [(tip.x - from.x) / length, (tip.y - from.y) / length]
  /** A point given as distance back from the tip, and distance to one side. */
  const at = (back: number, side: number) => `${tip.x - ux * back - uy * side} ${tip.y - uy * back + ux * side}`
  const half = size * 0.45
  switch (head) {
    case 'none':
      return null
    case 'triangle':
      return { d: `M${at(0, 0)}L${at(size, half)}L${at(size, -half)}Z`, filled: true }
    case 'open':
      return { d: `M${at(size, half)}L${at(0, 0)}L${at(size, -half)}`, filled: false }
    case 'circle': {
      const r = size * 0.35
      return { d: `M${at(0, 0)}A${r} ${r} 0 1 1 ${at(r * 2, 0)}A${r} ${r} 0 1 1 ${at(0, 0)}Z`, filled: true }
    }
    case 'bar':
      return { d: `M${at(0, half)}L${at(0, -half)}`, filled: false }
  }
}

export interface ArrowDrawing {
  readonly line: string
  /** The full path, for clicking on. */
  readonly hitArea: string
  readonly heads: readonly HeadDrawing[]
}

type DrawnArrow = Pick<SceneElement, 'path' | 'route' | 'link' | 'startHead' | 'endHead' | 'strokeWidth'>

/** Heads are drawn as ordinary shapes rather than SVG markers, which other programs often ignore. */
export function drawArrow({ path, route, link, startHead, endHead, strokeWidth }: DrawnArrow): ArrowDrawing {
  const total = lengthOf(path)
  const size = Math.min(6 + strokeWidth * 3.5, Math.max(strokeWidth, total * 0.45))
  // The line stops inside a solid head, so its square end never pokes out past the tip.
  const trims: Record<ArrowHead, number> = { none: 0, bar: 0, open: strokeWidth * 0.6, triangle: size * 0.8, circle: size * 0.35 }

  let line = trimStart(path, trims[startHead])
  line = trimStart(line.toReversed(), trims[endHead]).toReversed()
  const back = path.toReversed()
  const heads = [
    drawHead(startHead, path[0]!, trimStart(path, size)[0]!, size),
    drawHead(endHead, back[0]!, trimStart(back, size)[0]!, size)
  ].filter((head) => head !== null)
  const rounded = route === 'elbow'
  const strokes = drawLink(link, line, strokeWidth)
  return { line: strokes.map((stroke) => lineThrough(stroke, rounded && link === 'plain')).join(''), hitArea: lineThrough(path, rounded), heads }
}
