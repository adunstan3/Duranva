import { boundsOf, unionBounds, type Bounds, type Point } from '../scene/geometry'
import type { ElementId, Scene, SceneElement } from '../scene/model'
import { drawablesIn, movablesIn, outermost } from '../scene/tree'
import { movePatches, type Patches } from './transform'

export type Alignment = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom'
export type Direction = 'horizontal' | 'vertical'

interface Unit {
  /** Everything that moves, including what's inside a section. */
  readonly elements: readonly SceneElement[]
  readonly bounds: Bounds
}

/** Each selected thing, with a group counting as one. Attached arrows just follow their shapes. */
export function unitsIn(scene: Scene, selection: readonly ElementId[]): Unit[] {
  return outermost(scene, selection).flatMap((id): Unit[] => {
    const shown = drawablesIn(scene, [id])
    const [only] = shown
    if (shown.length === 1 && only!.kind === 'arrow' && (only!.startAttachment || only!.endAttachment)) return []
    const bounds = unionBounds(shown.map(boundsOf))
    return bounds ? [{ elements: movablesIn(scene, [id]), bounds }] : []
  })
}

const moveUnits = (moves: readonly (readonly [Unit, Point])[]): Patches =>
  Object.assign({}, ...moves.map(([unit, delta]) => movePatches(unit.elements, delta))) as Patches

export function alignPatches(units: readonly Unit[], alignment: Alignment): Patches {
  const all = unionBounds(units.map((u) => u.bounds))
  if (!all) return {}
  const offset = ({ bounds: b }: Unit): Point => {
    switch (alignment) {
      case 'left':
        return { x: all.x - b.x, y: 0 }
      case 'centre':
        return { x: all.x + all.width / 2 - b.x - b.width / 2, y: 0 }
      case 'right':
        return { x: all.x + all.width - b.x - b.width, y: 0 }
      case 'top':
        return { x: 0, y: all.y - b.y }
      case 'middle':
        return { x: 0, y: all.y + all.height / 2 - b.y - b.height / 2 }
      case 'bottom':
        return { x: 0, y: all.y + all.height - b.y - b.height }
    }
  }
  return moveUnits(units.map((unit) => [unit, offset(unit)]))
}

/** Makes the gaps between things equal. The two outer ones stay where they are. */
export function distributePatches(units: readonly Unit[], direction: Direction): Patches {
  if (units.length < 3) return {}
  const [start, size] = direction === 'horizontal' ? (['x', 'width'] as const) : (['y', 'height'] as const)
  const middle = ({ bounds }: Unit) => bounds[start] + bounds[size] / 2
  const sorted = [...units].sort((a, b) => middle(a) - middle(b))
  const [first, last] = [sorted[0]!.bounds, sorted.at(-1)!.bounds]
  const taken = sorted.reduce((sum, { bounds }) => sum + bounds[size], 0)
  const gap = (last[start] + last[size] - first[start] - taken) / (sorted.length - 1)
  let position = first[start]
  return moveUnits(
    sorted.map((unit) => {
      const shift = position - unit.bounds[start]
      position += unit.bounds[size] + gap
      return [unit, start === 'x' ? { x: shift, y: 0 } : { x: 0, y: shift }]
    })
  )
}
