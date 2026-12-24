import type { Bounds, ElementPatch, SceneElement } from '../scene/model'

export type Axis = 'x' | 'y'

const number = '(-?[\\d.]+(?:e-?\\d+)?)'
const pairs = new RegExp(`${number} ${number}`, 'g')

/** Mirrors an image in its own box, so what shows stays in the same place, however it's cropped or turned. */
export function flipPatch({ crop, outline, flipX, flipY }: SceneElement, axis: Axis): ElementPatch {
  const isAcross = axis === 'x'
  return {
    ...(isAcross ? { flipX: !flipX } : { flipY: !flipY }),
    crop: isAcross ? { ...crop, x: Math.max(0, 1 - crop.x - crop.width) } : { ...crop, y: Math.max(0, 1 - crop.y - crop.height) },
    outline: outline.replace(pairs, (_all, x: string, y: string) => (isAcross ? `${1 - Number(x)} ${y}` : `${x} ${1 - Number(y)}`))
  }
}

/** For drawing the whole picture in its box. */
export function flipTransform({ flipX, flipY }: Pick<SceneElement, 'flipX' | 'flipY'>, { x, y, width, height }: Bounds): string | undefined {
  if (!flipX && !flipY) return undefined
  return `translate(${flipX ? 2 * x + width : 0} ${flipY ? 2 * y + height : 0}) scale(${flipX ? -1 : 1} ${flipY ? -1 : 1})`
}
