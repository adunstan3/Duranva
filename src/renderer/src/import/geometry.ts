import type { Point } from '../scene/model'
import { children, find, numberOf } from './xml'

/** Where a shape ends up on its page, in the file's own units. */
export interface Placement {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly rotation: number
  readonly flipX: boolean
  readonly flipY: boolean
}

/** Moves something placed inside a group to where the group puts it. */
export type Place = (placement: Placement) => Placement

export function readPlacement(transform: Element | null): Placement | null {
  const [offset, extent] = [find(transform, 'off'), find(transform, 'ext')]
  if (!transform || !offset || !extent) return null
  return {
    x: numberOf(offset, 'x'),
    y: numberOf(offset, 'y'),
    width: numberOf(extent, 'cx'),
    height: numberOf(extent, 'cy'),
    rotation: numberOf(transform, 'rot') / 60_000,
    flipX: ['1', 'true'].includes(transform.getAttribute('flipH') ?? ''),
    flipY: ['1', 'true'].includes(transform.getAttribute('flipV') ?? '')
  }
}

export function groupPlace(transform: Element | null, outer: Place): Place {
  const group = readPlacement(transform)
  if (!group) return outer
  const [offset, extent] = [find(transform, 'chOff'), find(transform, 'chExt')]
  const inner = { x: numberOf(offset, 'x', group.x), y: numberOf(offset, 'y', group.y) }
  const scaleX = group.width / (numberOf(extent, 'cx', group.width) || 1)
  const scaleY = group.height / (numberOf(extent, 'cy', group.height) || 1)
  const centre = { x: group.x + group.width / 2, y: group.y + group.height / 2 }
  const angle = (group.rotation * Math.PI) / 180

  return (item) => {
    const width = item.width * scaleX
    const height = item.height * scaleY
    let x = group.x + (item.x - inner.x) * scaleX + width / 2 - centre.x
    let y = group.y + (item.y - inner.y) * scaleY + height / 2 - centre.y
    if (group.flipX) x = -x
    if (group.flipY) y = -y
    const turnedX = x * Math.cos(angle) - y * Math.sin(angle)
    const turnedY = x * Math.sin(angle) + y * Math.cos(angle)
    // A mirror turns clockwise into anticlockwise.
    const rotation = group.flipX === group.flipY ? item.rotation : -item.rotation
    return outer({
      x: centre.x + turnedX - width / 2,
      y: centre.y + turnedY - height / 2,
      width,
      height,
      rotation: rotation + group.rotation,
      flipX: item.flipX !== group.flipX,
      flipY: item.flipY !== group.flipY
    })
  }
}

const round = (n: number) => Math.round(n * 1e5) / 1e5

/** An elliptical arc as smooth curves of at most a quarter turn each. */
function arc(from: Point, radiusX: number, radiusY: number, start: number, sweep: number): Point[][] {
  const count = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-6))
  const step = sweep / count
  const handle = (4 / 3) * Math.tan(step / 4)
  const centre = { x: from.x - radiusX * Math.cos(start), y: from.y - radiusY * Math.sin(start) }
  const at = (x: number, y: number): Point => ({ x: centre.x + radiusX * x, y: centre.y + radiusY * y })
  return Array.from({ length: count }, (_, i) => {
    const [a, b] = [start + step * i, start + step * (i + 1)]
    return [
      at(Math.cos(a) - handle * Math.sin(a), Math.sin(a) + handle * Math.cos(a)),
      at(Math.cos(b) + handle * Math.sin(b), Math.sin(b) - handle * Math.cos(b)),
      at(Math.cos(b), Math.sin(b))
    ]
  })
}

/** A custom shape's edge, as fractions of its box. Null if it uses formulas we don't work out. */
export function readOutline(custom: Element | null, { flipX, flipY }: Placement): string | null {
  const commands: string[] = []
  for (const path of children(find(custom, 'pathLst'), 'path')) {
    const [width, height] = [numberOf(path, 'w'), numberOf(path, 'h')]
    if (!width || !height) return null
    let current: Point = { x: 0, y: 0 }
    const write = (letter: string, points: readonly Point[]) => {
      current = points.at(-1) ?? current
      const parts = points.map(({ x, y }) => {
        const [u, v] = [x / width, y / height]
        return `${round(flipX ? 1 - u : u)} ${round(flipY ? 1 - v : v)}`
      })
      commands.push(letter + parts.join(' '))
    }
    for (const command of children(path)) {
      const points = children(command, 'pt').map((point) => ({
        x: numberOf(point, 'x', NaN),
        y: numberOf(point, 'y', NaN)
      }))
      if (points.some(({ x, y }) => Number.isNaN(x + y))) return null
      if (command.localName === 'moveTo') write('M', points)
      else if (command.localName === 'lnTo') write('L', points)
      else if (command.localName === 'cubicBezTo') write('C', points)
      else if (command.localName === 'quadBezTo') write('Q', points)
      else if (command.localName === 'close') commands.push('Z')
      else if (command.localName === 'arcTo') {
        const values = ['wR', 'hR', 'stAng', 'swAng'].map((name) => numberOf(command, name, NaN))
        if (values.some(Number.isNaN)) return null
        const [radiusX, radiusY, start, sweep] = values as [number, number, number, number]
        const radians = Math.PI / 180 / 60_000
        for (const points of arc(current, radiusX, radiusY, start * radians, sweep * radians)) write('C', points)
      }
    }
  }
  return commands[0]?.startsWith('M') ? commands.join('') : null
}

/** Whether an outline is just the four edges of its box. */
export function isBox(outline: string): boolean {
  if (/[CQ]/.test(outline) || outline.lastIndexOf('M') > 0) return false
  const corners = outline.match(/[\d.e-]+ [\d.e-]+/g) ?? []
  const isCorner = (corner: string) => corner.split(' ').every((n) => Math.abs(Number(n) - Math.round(Number(n))) < 1e-3)
  return corners.length >= 4 && corners.length <= 5 && corners.every(isCorner) && new Set(corners).size === 4
}

/** Common ready-made shapes that Duranva has no tool for. */
export const presetOutlines: Record<string, string> = {
  rtTriangle: 'M0 0L1 1L0 1Z',
  parallelogram: 'M0.25 0L1 0L0.75 1L0 1Z',
  trapezoid: 'M0.25 0L0.75 0L1 1L0 1Z',
  chevron: 'M0 0L0.5 0L1 0.5L0.5 1L0 1L0.5 0.5Z',
  homePlate: 'M0 0L0.5 0L1 0.5L0.5 1L0 1Z',
  rightArrow: 'M0 0.25L0.5 0.25L0.5 0L1 0.5L0.5 1L0.5 0.75L0 0.75Z',
  leftArrow: 'M1 0.25L0.5 0.25L0.5 0L0 0.5L0.5 1L0.5 0.75L1 0.75Z',
  upArrow: 'M0.25 1L0.25 0.5L0 0.5L0.5 0L1 0.5L0.75 0.5L0.75 1Z',
  downArrow: 'M0.25 0L0.25 0.5L0 0.5L0.5 1L1 0.5L0.75 0.5L0.75 0Z',
  leftRightArrow: 'M0 0.5L0.25 0L0.25 0.25L0.75 0.25L0.75 0L1 0.5L0.75 1L0.75 0.75L0.25 0.75L0.25 1Z'
}
