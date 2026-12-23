import {
  centreOf,
  mapBounds,
  placeRotated,
  resizeBounds,
  rotatePoint,
  type Bounds,
  type Handle,
  type Point
} from '../scene/geometry'
import type { Patches } from '../arrows/solve'
import type { ElementPatch, SceneElement } from '../scene/model'
import { layoutText } from '../text/layout'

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

/** The angle within a full turn, without rounding noise. */
const tidyAngle = (degrees: number) => (Math.round((((degrees % 360) + 360) % 360) * 10) / 10) % 360

/** Turns everything together around one point. */
export function rotatePatches(elements: readonly SceneElement[], centre: Point, degrees: number): Patches {
  return Object.fromEntries(
    elements.map((e): [string, ElementPatch] => {
      if (e.kind === 'arrow') {
        const points = e.points.map((p) => rotatePoint(p, centre, degrees))
        const quarters = degrees / 90
        const swapped = e.squareFrom && (e.squareFrom === 'x' ? 'y' : 'x')
        const squareFrom = !Number.isInteger(quarters) ? null : quarters % 2 === 0 ? e.squareFrom : swapped
        return [e.id, { points, squareFrom }]
      }
      const { x, y } = rotatePoint(centreOf(e), centre, degrees)
      return [e.id, { x: x - e.width / 2, y: y - e.height / 2, rotation: tidyAngle(e.rotation + degrees) }]
    })
  )
}

/**
 * Resizing a text box re-wraps it, and it's never shorter than its words. Keeping its proportions
 * scales the letters instead. For a single element, `bounds` is its box before rotation.
 */
export function resizePatches(
  elements: readonly SceneElement[],
  bounds: Bounds,
  handle: Handle,
  drag: Point,
  keepAspect: boolean
): Patches {
  const only = elements.length === 1 ? elements[0] : undefined
  const rotation = only?.rotation ?? 0
  const delta = rotatePoint(drag, { x: 0, y: 0 }, -rotation)
  if (only?.kind === 'text' && !keepAspect) {
    const dragged = resizeBounds(bounds, handle, delta)
    const width = Math.max(only.fontSize, dragged.width)
    const isSide = handle === 'e' || handle === 'w'
    const height = isSide ? bounds.height : Math.max(dragged.height, layoutText({ ...only, width }).box.height)
    // The opposite side stays put.
    const x = handle.includes('w') ? bounds.x + bounds.width - width : bounds.x
    const y = handle.includes('n') ? bounds.y + bounds.height - height : bounds.y
    const next = placeRotated(bounds, { x, y, width, height }, rotation)
    // Without a height, the box follows the words as they wrap.
    return { [only.id]: isSide ? { x: next.x, y: next.y, width } : next }
  }
  if (only?.kind === 'coverage') {
    // The antenna stays where it is while its range follows the pointer.
    const grown = resizeBounds(bounds, handle, { x: delta.x * 2, y: delta.y * 2 }, true)
    const centre = centreOf(bounds)
    return { [only.id]: { ...grown, x: centre.x - grown.width / 2, y: centre.y - grown.height / 2 } }
  }
  // Stretching a turned shape one way would skew it, so those keep their proportions.
  if (!only && elements.some((e) => e.rotation !== 0)) keepAspect = true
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
      const mapped = placeRotated(bounds, mapBounds(e, bounds, next), rotation)
      return [e.id, e.kind === 'text' ? { ...mapped, fontSize: e.fontSize * scale } : mapped]
    })
  )
}
