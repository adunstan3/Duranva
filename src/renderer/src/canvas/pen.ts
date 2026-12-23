import type { Pen } from '../editor/preferences'
import { createElement } from '../scene/defaults'
import { boundsOfPoints, closestOnSegment, type Point } from '../scene/geometry'
import type { SceneElement } from '../scene/model'

export const penNames = { pen: 'Drawing', highlighter: 'Highlight' } as const
export type PenTool = keyof typeof penNames

export const isPenTool = (tool: string): tool is PenTool => tool in penNames

/** Drops points that barely change the line, so that long strokes stay small. */
export function thin(points: readonly Point[], tolerance: number): Point[] {
  const kept = new Set([0, points.length - 1])
  const spans: [number, number][] = [[0, points.length - 1]]
  while (spans.length > 0) {
    const [from, to] = spans.pop()!
    let [furthest, index] = [tolerance, -1]
    for (let i = from + 1; i < to; i++) {
      const point = points[i]!
      const near = closestOnSegment(point, points[from]!, points[to]!)
      const away = Math.hypot(point.x - near.x, point.y - near.y)
      if (away > furthest) [furthest, index] = [away, i]
    }
    if (index < 0) continue
    kept.add(index)
    spans.push([from, index], [index, to])
  }
  return points.filter((_, i) => kept.has(i))
}

/** Turns the path of the pointer into a smooth line. */
export function strokeElement(raw: readonly Point[], tool: PenTool, pen: Pen, tolerance: number): SceneElement {
  const points = thin(raw, tolerance)
  // A dot is a line too short to see, with round ends.
  if (points.length === 1 || boundsOfPoints(points).width + boundsOfPoints(points).height === 0) {
    points.splice(1, Infinity, { x: points[0]!.x + 0.01, y: points[0]!.y })
  }
  const { x, y, width, height } = boundsOfPoints(points)
  // Every shape needs some size, for its outline to be a fraction of.
  const box = { x, y, width: Math.max(1, width), height: Math.max(1, height) }
  const at = (p: Point) => `${round((p.x - box.x) / box.width)} ${round((p.y - box.y) / box.height)}`
  const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const curves = points.slice(1, -1).map((point, i) => {
    const next = points[i + 2]!
    return `Q${at(point)} ${at(i + 3 === points.length ? next : middle(point, next))}`
  })
  const outline = `M${at(points[0]!)}${curves.length > 0 ? curves.join('') : `L${at(points[1]!)}`}`
  return { ...createElement('freeform', box), ...pen, fill: 'transparent', isHighlight: tool === 'highlighter', opacity: tool === 'highlighter' ? 0.4 : 1, outline }
}

const round = (value: number) => Number(value.toFixed(5))
