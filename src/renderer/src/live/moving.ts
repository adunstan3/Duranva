import type { Patches } from '../editor/transform'
import type { Point } from '../scene/geometry'
import type { ElementId, ElementPatch, SceneElement } from '../scene/model'
import { isEqual, own } from './change'

/** With more than this, the others see it once it's let go. */
export const mostMoving = 300
const mostPoints = 1000
const keys = ['x', 'y', 'width', 'height', 'rotation', 'points'] as const

export const noMoves: Patches = {}

/** Where things are during a drag that isn't finished yet. Other previews, such as colours, are left out. */
export function movesIn(elements: Readonly<Record<ElementId, SceneElement>>, preview: Patches): Patches {
  const moves = Object.entries(preview).flatMap(([id, patch]) => {
    const element = own(elements, id)
    const changed = element ? keys.filter((key) => patch[key] !== undefined && !isEqual(patch[key], element[key])) : []
    return changed.length > 0 ? [[id, Object.fromEntries(changed.map((key) => [key, patch[key]]))] as const] : []
  })
  return moves.length === 0 || moves.length > mostMoving ? noMoves : Object.fromEntries(moves)
}

const isPoint = (value: unknown): value is Point => {
  const { x, y } = (value ?? {}) as Record<string, unknown>
  return Number.isFinite(x) && Number.isFinite(y)
}

/** Keeps only what makes sense of moves that came from outside. */
export function checkMoves(elements: Readonly<Record<ElementId, SceneElement>>, input: unknown): Patches {
  if (typeof input !== 'object' || input === null) return noMoves
  const entries = Object.entries(input)
  if (entries.length === 0 || entries.length > mostMoving) return noMoves
  return Object.fromEntries(
    entries.flatMap(([id, value]) => {
      const element = own(elements, id)
      if (!element) return []
      const given = (value ?? {}) as Record<string, unknown>
      const patch: Record<string, unknown> = {}
      for (const key of ['x', 'y', 'rotation'] as const) if (Number.isFinite(given[key])) patch[key] = given[key]
      for (const key of ['width', 'height'] as const) if (Number.isFinite(given[key]) && (given[key] as number) >= 0) patch[key] = given[key]
      const { points } = given
      if (element.kind === 'arrow' && Array.isArray(points) && points.length >= 2 && points.length <= mostPoints && points.every(isPoint)) patch.points = points.map(({ x, y }) => ({ x, y }))
      return Object.keys(patch).length > 0 ? [[id, patch as ElementPatch] as const] : []
    })
  )
}
