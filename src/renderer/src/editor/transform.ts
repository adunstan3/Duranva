import { mapBounds, resizeBounds, type Bounds, type Handle, type Point } from '../scene/geometry'
import type { Patches } from '../arrows/solve'
import type { ElementPatch, SceneElement } from '../scene/model'

export type { Patches }

export function movePatches(elements: readonly SceneElement[], delta: Point): Patches {
  const moving = new Set(elements.map((e) => e.id))
  return Object.fromEntries(
    elements.map((e): [string, ElementPatch] => {
      const position = { x: e.x + delta.x, y: e.y + delta.y }
      if (e.kind !== 'arrow') return [e.id, position]
      const points = e.points.map((p) => ({ x: p.x + delta.x, y: p.y + delta.y }))
      const comesAlong = [e.startAttachment, e.endAttachment].some((a) => a && moving.has(a.id))
      // Dragging an arrow by itself pulls it off the shapes it was attached to.
      return [e.id, comesAlong ? { points } : { points, startAttachment: null, endAttachment: null }]
    })
  )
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
      return { [only.id]: { x: next.x, width: next.width } }
    }
    keepAspect = true
  }
  const next = resizeBounds(bounds, handle, delta, keepAspect)
  const scale = bounds.height > 0 ? next.height / bounds.height : 1
  return Object.fromEntries(
    elements.map((e): [string, ElementPatch] => {
      if (e.kind === 'arrow') {
        const points = e.points.map((p) => {
          const { x, y } = mapBounds({ ...p, width: 0, height: 0 }, bounds, next)
          return { x, y }
        })
        return [e.id, { points }]
      }
      const mapped = mapBounds(e, bounds, next)
      return [e.id, e.kind === 'text' ? { ...mapped, fontSize: e.fontSize * scale } : mapped]
    })
  )
}
