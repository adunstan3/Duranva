import type { SceneElement } from './model'
import type { MapScale, Settings } from './settings'

/** A distance in pixels as a real one, such as "2.5 km". */
export function formatDistance(pixels: number, { perPixel, unit }: MapScale): string {
  const value = pixels * perPixel
  return `${Number(value.toPrecision(3)).toLocaleString('en-US', { maximumFractionDigits: 6 })} ${unit}`
}

export const lengthOf = ({ path }: SceneElement): number =>
  path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i]!.x, p.y - path[i]!.y), 0)

/** Whether an element has a length or range that can be shown. */
export const canMeasure = ({ kind }: SceneElement) => kind === 'arrow' || kind === 'coverage'

const cache = new WeakMap<SceneElement, { scale: MapScale | null; result: SceneElement }>()

/** The element as it's drawn: with any object data and distance added to its own text. */
export function labelled(element: SceneElement, { scale }: Pick<Settings, 'scale'>): SceneElement {
  const { kind, text, data, showData, showDistance } = element
  const showsDistance = showDistance && scale && kind === 'arrow'
  if (kind === 'text' || kind === 'table' || (!showsDistance && !(showData && data.length > 0))) return element
  const known = cache.get(element)
  if (known && known.scale === scale) return known.result
  const lines = [
    text,
    ...(showData ? data.map(({ name, value }) => (name && value ? `${name}: ${value}` : name || value)) : []),
    showsDistance ? formatDistance(lengthOf(element), scale) : ''
  ]
  const result = { ...element, text: lines.filter(Boolean).join('\n') }
  cache.set(element, { scale, result })
  return result
}
