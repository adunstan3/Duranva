import { createElement } from './defaults'
import { solveArrow } from '../arrows/solve'
import { isAssetId } from '../document/assets'
import { applyOperations, arrowHeads, arrowRoutes, elementKinds, linkTypes, pageFormats, type Bounds, type ElementId, type Scene, type SceneElement } from './model'
import { maximumColumns, maximumRows } from '../text/table'
import { maximumRings, maximumSides, maximumStarDepth, minimumSides } from './outline'
import { defaultSettings, parseMarking } from './settings'
import { isContainer, restructure } from './tree'

const choices: Record<string, readonly string[]> = {
  strokeStyle: ['solid', 'dashed', 'dotted'],
  align: ['left', 'center', 'right'],
  verticalAlign: ['top', 'middle', 'bottom'],
  list: ['none', 'bullet', 'number'],
  format: ['free', ...Object.keys(pageFormats)],
  pattern: ['plain', 'hatched'],
  route: arrowRoutes,
  link: linkTypes,
  startHead: arrowHeads,
  endHead: arrowHeads
}
const colourKeys = ['fill', 'stroke', 'textColor']
const ranges: Record<string, readonly [minimum: number, maximum: number]> = {
  width: [0, Infinity],
  height: [0, Infinity],
  strokeWidth: [0, Infinity],
  cornerRadius: [0, Infinity],
  sides: [minimumSides, maximumSides],
  starDepth: [0, maximumStarDepth],
  beamwidth: [1, 360],
  rings: [1, maximumRings],
  opacity: [0, 1],
  rotation: [0, 360],
  fontSize: [1, Infinity]
}

const wholeNumbers = ['sides', 'rings']
const maximumPoints = 1000
const maximumFields = 200
const outlinePattern = /^(?:M[-\d. e]+(?:[MLCQ][-\d. e]+|Z)*)?$/

function isPoint(value: unknown): boolean {
  const { x, y } = (value ?? {}) as Record<string, unknown>
  return Number.isFinite(x) && Number.isFinite(y)
}

function isField(value: unknown): value is { name: string; value: string } {
  const { name, value: content } = (value ?? {}) as Record<string, unknown>
  return typeof name === 'string' && typeof content === 'string'
}

function areCells(rows: readonly unknown[]): boolean {
  const columns = Array.isArray(rows[0]) ? rows[0].length : 0
  return (
    rows.length <= maximumRows &&
    columns > 0 &&
    columns <= maximumColumns &&
    rows.every((row) => Array.isArray(row) && row.length === columns && row.every((text) => typeof text === 'string'))
  )
}

/** Checks one value from outside against the type of its default. */
function isValid(key: string, value: unknown, fallback: unknown): boolean {
  if (key === 'parent' || key === 'layerSet' || key === 'master') return value === null || typeof value === 'string'
  if (key === 'squareFrom') return value === null || value === 'x' || value === 'y'
  if (key === 'marking') return value === null || parseMarking(value)?.text === (value as { text?: unknown } | undefined)?.text
  if (key === 'asset') return value === null || isAssetId(value)
  if (key === 'crop') {
    if (!isPoint(value)) return false
    const { x, y, width, height } = value as Bounds
    const slack = 1e-6
    return x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= 1 + slack && y + height <= 1 + slack
  }
  if (key === 'startAttachment' || key === 'endAttachment') {
    return value === null || (isPoint(value) && typeof (value as Record<string, unknown>).id === 'string')
  }
  if (key === 'points') {
    const isArrow = (fallback as unknown[]).length > 0
    return isArrow && Array.isArray(value) && value.length >= 2 && value.length <= maximumPoints && value.every(isPoint)
  }
  if (key === 'cells') {
    const isTable = (fallback as unknown[]).length > 0
    return isTable && Array.isArray(value) && areCells(value)
  }
  if (key === 'outline') return typeof value === 'string' && outlinePattern.test(value)
  // Always worked out again from the points.
  if (key === 'path') return false
  if (typeof value !== typeof fallback) return false
  if (typeof value === 'number') {
    const [minimum, maximum] = ranges[key] ?? [-Infinity, Infinity]
    return Number.isFinite(value) && value >= minimum && value <= maximum && (!wholeNumbers.includes(key) || Number.isInteger(value))
  }
  if (choices[key]) return choices[key].includes(value as string)
  if (colourKeys.includes(key)) return value === 'transparent' || /^#[0-9a-f]{6}$/i.test(value as string)
  return true
}

/**
 * Objects used to have data, which could show below their text. What showed becomes ordinary text.
 * The rest is dropped, so that a drawing never holds facts that nobody can see.
 */
function textWithData({ text }: SceneElement, { kind, data, showData }: Record<string, unknown>): string {
  if (showData !== true || kind === 'text' || kind === 'table') return text
  if (!Array.isArray(data) || data.length > maximumFields || !data.every(isField)) return text
  const lines = data.map(({ name, value }) => (name && value ? `${name}: ${value}` : name || value))
  return [text, ...lines].filter(Boolean).join('\n')
}

/**
 * Rebuilds elements from a file or the clipboard. Unknown fields are dropped, missing or damaged
 * ones get defaults, and elements that make no sense are left out.
 */
export function parseElements(input: unknown): SceneElement[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<ElementId>()
  return input.flatMap((raw: unknown): SceneElement[] => {
    if (typeof raw !== 'object' || raw === null) return []
    const source = raw as Record<string, unknown>
    const kind = elementKinds.find((k) => k === source.kind)
    if (!kind || typeof source.id !== 'string' || !source.id || seen.has(source.id)) return []
    seen.add(source.id)
    // Polygons from before this setting keep the way they stood. Highlights used to be known only by name.
    const isHighlight = kind === 'freeform' && /^Highlight \d+$/.test(String(source.name))
    const defaults = { ...createElement(kind, { x: 0, y: 0, width: 100, height: 100 }), standsFlat: false, isHighlight }
    const element = { ...Object.fromEntries(
      Object.entries(defaults).map(([key, fallback]) => [key, isValid(key, source[key], fallback) ? source[key] : fallback])
    ), id: source.id, kind } as SceneElement
    return [{ ...element, text: textWithData(element, source) }]
  })
}

/** Builds a scene from checked elements, repairing links to parents that are missing or circular. */
export function sceneFromElements(elements: readonly SceneElement[], settings = defaultSettings): Scene {
  const byId: Record<ElementId, SceneElement> = Object.fromEntries(elements.map((e) => [e.id, e]))
  for (const element of elements) {
    if (element.kind === 'section') byId[element.id] = { ...element, parent: null }
  }
  for (const element of Object.values(byId)) {
    const seen = new Set([element.id])
    let parent = element.parent
    while (parent !== null) {
      const next = byId[parent]
      if (!next || !isContainer(next.kind) || seen.has(parent)) {
        byId[element.id] = { ...byId[element.id]!, parent: null }
        break
      }
      seen.add(parent)
      parent = next.parent
    }
  }
  for (const { id, kind } of elements) {
    if (kind === 'arrow') byId[id] = { ...byId[id]!, ...solveArrow(byId[id]!, (other) => byId[other]) }
  }
  const scene: Scene = { elements: byId, order: elements.map((e) => e.id), settings }
  return applyOperations(scene, restructure(scene)).scene
}
