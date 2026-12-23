import { createElement } from './defaults'
import { applyOperations, elementKinds, type ElementId, type Scene, type SceneElement } from './model'
import { maximumSides, maximumStarDepth, minimumSides } from './outline'
import { isContainer, restructure } from './tree'

const choices: Record<string, readonly string[]> = {
  strokeStyle: ['solid', 'dashed', 'dotted'],
  align: ['left', 'center', 'right'],
  verticalAlign: ['top', 'middle', 'bottom']
}
const colourKeys = ['fill', 'stroke', 'textColor']
const ranges: Record<string, readonly [minimum: number, maximum: number]> = {
  width: [0, Infinity],
  height: [0, Infinity],
  strokeWidth: [0, Infinity],
  cornerRadius: [0, Infinity],
  sides: [minimumSides, maximumSides],
  starDepth: [0, maximumStarDepth],
  opacity: [0, 1],
  fontSize: [1, Infinity]
}

/** Checks one value from outside against the type of its default. */
function isValid(key: string, value: unknown, fallback: unknown): boolean {
  if (key === 'parent') return value === null || typeof value === 'string'
  if (typeof value !== typeof fallback) return false
  if (typeof value === 'number') {
    const [minimum, maximum] = ranges[key] ?? [-Infinity, Infinity]
    return Number.isFinite(value) && value >= minimum && value <= maximum && (key !== 'sides' || Number.isInteger(value))
  }
  if (choices[key]) return choices[key].includes(value as string)
  if (colourKeys.includes(key)) return value === 'transparent' || /^#[0-9a-f]{6}$/i.test(value as string)
  return true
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
    const defaults = createElement(kind, { x: 0, y: 0, width: 100, height: 100 })
    const element = Object.fromEntries(
      Object.entries(defaults).map(([key, fallback]) => [key, isValid(key, source[key], fallback) ? source[key] : fallback])
    )
    return [{ ...element, id: source.id, kind } as SceneElement]
  })
}

/** Builds a scene from checked elements, repairing links to parents that are missing or circular. */
export function sceneFromElements(elements: readonly SceneElement[]): Scene {
  const byId: Record<ElementId, SceneElement> = Object.fromEntries(elements.map((e) => [e.id, e]))
  for (const element of elements) {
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
  const scene: Scene = { elements: byId, order: elements.map((e) => e.id) }
  return applyOperations(scene, restructure(scene)).scene
}
