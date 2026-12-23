/**
 * What older drawings could show that this version has no feature for. What showed becomes ordinary
 * text, which can be edited. The rest is dropped, so that a drawing never holds facts nobody can see.
 */

type Source = Record<string, unknown>

const maximumFields = 200
const units = ['m', 'km', 'ft', 'mi', 'nmi']

function isField(value: unknown): value is { name: string; value: string } {
  const { name, value: content } = (value ?? {}) as Source
  return typeof name === 'string' && typeof content === 'string'
}

/** Facts about an object, such as a frequency. */
function dataLines({ kind, data, showData }: Source): string[] {
  if (showData !== true || kind === 'text' || kind === 'table') return []
  if (!Array.isArray(data) || data.length > maximumFields || !data.every(isField)) return []
  return data.map(({ name, value }) => (name && value ? `${name}: ${value}` : name || value))
}

/** The length of an arrow on a map with a scale. */
function distanceLines({ kind, path, showDistance }: Source, settings: unknown): string[] {
  const { perPixel, unit } = ((settings as { scale?: unknown } | null | undefined)?.scale ?? {}) as Source
  if (showDistance !== true || kind !== 'arrow' || !Array.isArray(path)) return []
  if (typeof perPixel !== 'number' || typeof unit !== 'string' || !units.includes(unit)) return []
  const points = path.map((point) => (point ?? {}) as { x: number; y: number })
  const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y), 0)
  const distance = Number((length * perPixel).toPrecision(3))
  return Number.isFinite(distance) && distance > 0 ? [`${distance.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${unit}`] : []
}

export const withOlderLabels = (text: string, source: Source, settings: unknown): string =>
  [text, ...dataLines(source), ...distanceLines(source, settings)].filter(Boolean).join('\n')
