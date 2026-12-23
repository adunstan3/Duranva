import type { Bounds, Point } from '../scene/geometry'

/** `x` and `y` are the canvas position shown at the top-left corner of the view. */
export interface Camera extends Point {
  readonly zoom: number
}

export interface Size {
  readonly width: number
  readonly height: number
}

export const minimumZoom = 0.05
export const maximumZoom = 20

export function toCanvas(camera: Camera, point: Point): Point {
  return { x: camera.x + point.x / camera.zoom, y: camera.y + point.y / camera.zoom }
}

export function toScreen(camera: Camera, bounds: Bounds): Bounds {
  return {
    x: (bounds.x - camera.x) * camera.zoom,
    y: (bounds.y - camera.y) * camera.zoom,
    width: bounds.width * camera.zoom,
    height: bounds.height * camera.zoom
  }
}

/** Zooms while keeping whatever is under `anchor` (a screen position) in place. */
export function zoomAt(camera: Camera, anchor: Point, requestedZoom: number): Camera {
  const zoom = Math.min(maximumZoom, Math.max(minimumZoom, requestedZoom))
  const fixed = toCanvas(camera, anchor)
  return { x: fixed.x - anchor.x / zoom, y: fixed.y - anchor.y / zoom, zoom }
}

export function fitBounds(bounds: Bounds, view: Size, padding = 80): Camera {
  const available = {
    width: Math.max(1, view.width - padding * 2),
    height: Math.max(1, view.height - padding * 2)
  }
  const ideal = Math.min(available.width / bounds.width, available.height / bounds.height)
  const zoom = Math.min(2, Math.max(minimumZoom, ideal))
  return {
    x: bounds.x + bounds.width / 2 - view.width / zoom / 2,
    y: bounds.y + bounds.height / 2 - view.height / zoom / 2,
    zoom
  }
}
