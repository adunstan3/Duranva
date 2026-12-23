import { placeRotated, resizeBounds, rotatePoint, type Bounds, type Handle, type Point } from '../scene/geometry'
import type { ElementPatch, SceneElement } from '../scene/model'

export const wholeImage: Bounds = { x: 0, y: 0, width: 1, height: 1 }

/** Where the whole picture would be, including the parts that are cropped away. */
export function fullImageBounds({ x, y, width, height, crop }: SceneElement): Bounds {
  const full = { width: width / crop.width, height: height / crop.height }
  return { x: x - crop.x * full.width, y: y - crop.y * full.height, ...full }
}

const clamp = (value: number, minimum: number, maximum: number) => Math.min(maximum, Math.max(minimum, value))
const smallest = 4

/** Moves one edge or corner of the crop, while the picture itself stays still. */
export function dragCrop(element: SceneElement, handle: Handle, drag: Point): ElementPatch {
  const full = fullImageBounds(element)
  const delta = rotatePoint(drag, { x: 0, y: 0 }, -element.rotation)
  const { x, y, width, height } = element
  const moved = resizeBounds(element, handle, {
    x: handle.includes('w')
      ? clamp(delta.x, full.x - x, width - smallest)
      : clamp(delta.x, smallest - width, full.x + full.width - x - width),
    y: handle.includes('n')
      ? clamp(delta.y, full.y - y, height - smallest)
      : clamp(delta.y, smallest - height, full.y + full.height - y - height)
  })
  const crop = {
    x: (moved.x - full.x) / full.width,
    y: (moved.y - full.y) / full.height,
    width: moved.width / full.width,
    height: moved.height / full.height
  }
  return { ...placeRotated(element, moved, element.rotation), crop }
}

/** Slides the picture behind the crop. */
export function slideImage(element: SceneElement, drag: Point): ElementPatch {
  const full = fullImageBounds(element)
  const delta = rotatePoint(drag, { x: 0, y: 0 }, -element.rotation)
  const { crop } = element
  return {
    crop: {
      ...crop,
      x: clamp(crop.x - delta.x / full.width, 0, 1 - crop.width),
      y: clamp(crop.y - delta.y / full.height, 0, 1 - crop.height)
    }
  }
}

export function resetCrop(element: SceneElement): ElementPatch {
  return { ...placeRotated(element, fullImageBounds(element), element.rotation), crop: wholeImage }
}
