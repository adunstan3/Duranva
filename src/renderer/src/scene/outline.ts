import { centreOf, rotatePoint, type Point } from './geometry'
import type { SceneElement } from './model'

export const minimumSides = 3
export const maximumSides = 100
export const maximumStarDepth = 0.95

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
  const corners = cornersOf(element)
  if (corners.length > 0) return corners
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height }
  ]
}

/** Stretches an outline of fractions over the element's box. */
export const scaledOutline = ({ outline, x, y, width, height }: SceneElement): string =>
  outline.replace(/(-?[\d.]+(?:e-?\d+)?) (-?[\d.]+(?:e-?\d+)?)/g, (_all, u: string, v: string) => {
    return `${x + Number(u) * width} ${y + Number(v) * height}`
  })

/** The corners of a straight-sided shape before it's rotated, clockwise from the top. */
export function cornersOf({ kind, x, y, width, height, sides, starDepth }: SceneElement): Point[] {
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
      const isStar = starDepth > 0
      const count = isStar ? sides * 2 : sides
      return Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * 2 * Math.PI
        // Measured from the middle of a side, so a shallow star starts out as the plain polygon.
        const radius = isStar && i % 2 === 1 ? Math.cos(Math.PI / sides) * (1 - starDepth) : 1
        return {
          x: centre.x + (Math.sin(angle) * radius * width) / 2,
          y: centre.y - (Math.cos(angle) * radius * height) / 2
        }
      })
    }
    default:
      return []
  }
}
