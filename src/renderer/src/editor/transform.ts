import { mapBounds, resizeBounds, type Bounds, type Handle, type Point } from '../scene/geometry'
import type { ElementId, ElementPatch, SceneElement } from '../scene/model'
import { completePatch } from '../text/layout'

export type Patches = Readonly<Record<ElementId, ElementPatch>>

export function movePatches(elements: readonly SceneElement[], delta: Point): Patches {
  return Object.fromEntries(elements.map((e) => [e.id, { x: e.x + delta.x, y: e.y + delta.y }]))
}

/** Side handles re-wrap a text box. Corner handles scale its letters. */
export function resizePatches(
  elements: readonly SceneElement[],
  bounds: Bounds,
  handle: Handle,
  delta: Point,
  keepAspect: boolean
): Patches {
  const [only] = elements
  if (elements.length === 1 && only?.kind === 'text') {
    if (handle === 'e' || handle === 'w') {
      const room = Math.max(0, bounds.width - only.fontSize)
      const x = handle === 'e' ? Math.max(-room, delta.x) : Math.min(room, delta.x)
      const next = resizeBounds(bounds, handle, { x, y: 0 })
      return { [only.id]: completePatch(only, { x: next.x, width: next.width }) }
    }
    keepAspect = true
  }
  const next = resizeBounds(bounds, handle, delta, keepAspect)
  const scale = next.height / bounds.height
  return Object.fromEntries(
    elements.map((e) => {
      const mapped = mapBounds(e, bounds, next)
      return [e.id, e.kind === 'text' ? completePatch(e, { ...mapped, fontSize: e.fontSize * scale }) : mapped]
    })
  )
}
