import { centreOf, rotatePoint, type Bounds, type Point } from './geometry'
import type { SceneElement } from './model'

/** Whether a freeform is a line rather than an area, such as a stroke of the pen. */
export const isOpenLine = ({ kind, outline }: SceneElement) => kind === 'freeform' && !outline.includes('Z')

export const minimumSides = 3
export const maximumSides = 100
export const maximumStarDepth = 0.95
export const maximumRings = 20

const ellipseSteps = 64

/** The edge of a shape as straight lines, which is close enough to attach arrows to. */
export function outlineOf(element: SceneElement): Point[] {
  return uprightOutline(element).map((point) => rotatePoint(point, centreOf(element), element.rotation))
}

function uprightOutline(element: SceneElement): Point[] {
  const { kind, x, y, width, height } = element
  if (kind === 'ellipse') {
    return Array.from({ length: ellipseSteps }, (_, i) => {
      const angle = (i / ellipseSteps) * 2 * Math.PI
      return { x: x + (width * (1 + Math.cos(angle))) / 2, y: y + (height * (1 + Math.sin(angle))) / 2 }
    })
  }
  if (kind === 'coverage') {
    const { beamwidth } = element
    const steps = Math.max(2, Math.ceil((ellipseSteps * beamwidth) / 360))
    const edge = Array.from({ length: steps + 1 }, (_, i) => coveragePoint(element, (i / steps - 0.5) * beamwidth))
    return beamwidth === 360 ? edge.slice(1) : [centreOf(element), ...edge]
  }
  const corners = cornersOf(element)
  if (corners.length > 0) return corners
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height }
  ]
}

/** A point on the edge of coverage, by its direction in degrees clockwise from straight up. */
function coveragePoint(element: SceneElement, degrees: number, range = 1): Point {
  const { x, y } = centreOf(element)
  const angle = (degrees * Math.PI) / 180
  return {
    x: x + (Math.sin(angle) * range * element.width) / 2,
    y: y - (Math.cos(angle) * range * element.height) / 2
  }
}

/** The edge of coverage as an SVG path, and the shorter ranges inside it. */
export function coveragePaths(element: SceneElement): { edge: string; rings: string } {
  const { width, height, beamwidth, rings } = element
  const centre = centreOf(element)
  const arc = (range: number) => {
    const size = `${(width * range) / 2} ${(height * range) / 2} 0`
    const [from, middle, to] = [-0.5, 0, 0.5].map((part) => coveragePoint(element, part * beamwidth, range)) as [Point, Point, Point]
    // Two halves, because a single arc can't go all the way round.
    return `M${from.x} ${from.y}A${size} 0 1 ${middle.x} ${middle.y}A${size} 0 1 ${to.x} ${to.y}`
  }
  return {
    edge: arc(1) + (beamwidth === 360 ? 'Z' : `L${centre.x} ${centre.y}Z`),
    rings: Array.from({ length: rings - 1 }, (_, i) => arc((i + 1) / rings)).join('')
  }
}

/** Stretches an outline of fractions over the element's box. */
export const scaledOutline = ({ outline, x, y, width, height }: Pick<SceneElement, 'outline' | 'x' | 'y' | 'width' | 'height'>): string =>
  outline.replace(/(-?[\d.]+(?:e-?\d+)?) (-?[\d.]+(?:e-?\d+)?)/g, (_all, u: string, v: string) => {
    return `${x + Number(u) * width} ${y + Number(v) * height}`
  })

/** The corners of a polygon inside a circle with a radius of 1, clockwise from the top. */
function unitCorners({ sides, starDepth, standsFlat }: Pick<SceneElement, 'sides' | 'starDepth' | 'standsFlat'>): Point[] {
  const isStar = starDepth > 0
  const count = isStar ? sides * 2 : sides
  // Half a side further round, an even number of sides has a flat one at the bottom. Odd ones already do.
  const turn = standsFlat && sides % 2 === 0 ? Math.PI / sides : 0
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * 2 * Math.PI + turn
    // Measured from the middle of a side, so a shallow star starts out as the plain polygon.
    const radius = isStar && i % 2 === 1 ? Math.cos(Math.PI / sides) * (1 - starDepth) : 1
    return { x: Math.sin(angle) * radius, y: -Math.cos(angle) * radius }
  })
}

/** The space that a polygon with equal sides takes up inside that circle. */
function unitBox(sides: number): Bounds {
  const corners = unitCorners({ sides, starDepth: 0, standsFlat: true })
  const [xs, ys] = [corners.map((p) => p.x), corners.map((p) => p.y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

/** How tall a polygon with equal sides is, compared to its width. */
export function regularProportion(sides: number): number {
  const { width, height } = unitBox(sides)
  return height / width
}

/** How tall a shape is, compared to its width, when its sides are all as long. */
export function equalProportion({ kind, sides, standsFlat }: Pick<SceneElement, 'kind' | 'sides' | 'standsFlat'>): number {
  if (kind === 'triangle') return regularProportion(3)
  return kind === 'polygon' && standsFlat ? regularProportion(sides) : 1
}

/** Polygons with three or four sides are the same as simpler shapes. */
export function simplestKind({ kind, sides, starDepth, standsFlat }: SceneElement): SceneElement['kind'] {
  if (kind !== 'polygon' || !standsFlat || starDepth > 0) return kind
  return sides === 3 ? 'triangle' : sides === 4 ? 'rectangle' : kind
}

/** The corners of a straight-sided shape before it's rotated, clockwise from the top. */
export function cornersOf(element: SceneElement): Point[] {
  const { kind, x, y, width, height, sides, standsFlat } = element
  const centre = { x: x + width / 2, y: y + height / 2 }
  switch (kind) {
    case 'triangle':
      return [
        { x: centre.x, y },
        { x: x + width, y: y + height },
        { x, y: y + height }
      ]
    case 'diamond':
      return [
        { x: centre.x, y },
        { x: x + width, y: centre.y },
        { x: centre.x, y: y + height },
        { x, y: centre.y }
      ]
    case 'polygon': {
      const box = standsFlat ? unitBox(sides) : { x: -1, y: -1, width: 2, height: 2 }
      return unitCorners(element).map((p) => ({
        x: x + ((p.x - box.x) / box.width) * width,
        y: y + ((p.y - box.y) / box.height) * height
      }))
    }
    default:
      return []
  }
}
