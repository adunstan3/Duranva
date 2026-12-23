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

/** Room for the toolbar, which covers the left of the canvas. */
const toolbarWidth = 136

export function fitBounds(bounds: Bounds, view: Size, padding = 48): Camera {
  const left = Math.max(padding, toolbarWidth)
  const available = {
    width: Math.max(1, view.width - left - padding),
    height: Math.max(1, view.height - padding * 2)
  }
  const ideal = Math.min(available.width / bounds.width, available.height / bounds.height)
  const zoom = Math.min(2, Math.max(minimumZoom, ideal))
  return {
    x: bounds.x + bounds.width / 2 - (view.width + left - padding) / zoom / 2,
    y: bounds.y + bounds.height / 2 - view.height / zoom / 2,
    zoom
  }
}

/** In screen pixels, between numbers on a ruler. */
const minimumSpacing = 60

/** The smallest of 1, 2, 5, 10, 20, 50… that leaves enough room for the numbers. */
export function rulerStep(zoom: number): number {
  const smallest = minimumSpacing / zoom
  const power = 10 ** Math.floor(Math.log10(smallest))
  return [1, 2, 5, 10].map((n) => n * power).find((step) => step >= smallest)!
}
