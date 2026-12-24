import { solveArrow } from '../arrows/solve'
import { linkStyles } from '../arrows/links'
import { symbolArt, symbolName } from '../library/library'
import { createElement } from '../scene/defaults'
import { boundsOf, centreOf, unionBounds, type Point } from '../scene/geometry'
import { applyOperations, type ElementId, type Operation, type Scene, type SceneElement } from '../scene/model'
import { ancestorsOf, drawablesIn, isHidden, removeOperations, withDescendants } from '../scene/tree'
import { layoutText } from '../text/layout'
import { lineSpacing, textWidth } from '../text/measure'
import { matchStyle } from './copiedStyle'
import { rotatePatches } from './transform'

export const legendName = 'Legend'

const padding = 16
const iconSize = 32
const rowHeight = 42
const gap = 12
const titleSize = 20
const labelSize = 16
/** Where the names start. */
const labelLeft = padding + iconSize + gap

interface Entry {
  readonly key: string
  readonly name: string
  /** The element shown beside the name, in a box of the given size. */
  readonly sample: (x: number, y: number) => SceneElement
}

function entryFor(element: SceneElement): Entry | null {
  const { kind, symbol, link, stroke, fill, strokeWidth } = element
  if (kind === 'symbol') {
    const art = symbolArt(symbol)
    if (!art) return null
    const [, , width, height] = art.viewBox
    const scale = iconSize / Math.max(width, height)
    const size = { width: width * scale, height: height * scale }
    return {
      key: `${symbol} ${stroke} ${fill}`,
      name: symbolName(symbol),
      sample: (x, y) => ({
        ...createElement('symbol', { x: x + (iconSize - size.width) / 2, y: y + (iconSize - size.height) / 2, ...size }, symbolName(symbol)),
        symbol,
        stroke,
        fill,
        strokeWidth: Math.min(1.5, strokeWidth)
      })
    }
  }
  if (kind === 'coverage') {
    const name = element.name.replace(/ \d+$/, '')
    return {
      key: `coverage ${name} ${stroke} ${fill}`,
      name,
      sample: (x, y) => {
        // A narrow beam only fills the top half of its box, so it's drawn larger to look the same size.
        const size = element.beamwidth < 180 ? iconSize * 1.6 : iconSize
        const box = { x: x + (iconSize - size) / 2, y, width: size, height: size }
        const { beamwidth, pattern } = element
        return { ...createElement('coverage', box, name), beamwidth, pattern, rings: Math.min(3, element.rings), stroke, fill, strokeWidth: 1.5 }
      }
    }
  }
  if (kind === 'arrow' && link !== 'plain') {
    const { name } = linkStyles[link]
    return {
      key: `link ${link} ${stroke}`,
      name,
      sample: (x, y) => {
        const box = { x: x - 4, y: y + iconSize / 2, width: iconSize + 8, height: 0 }
        const arrow = { ...createElement('arrow', box, name), link, stroke, strokeWidth: 1.5, endHead: 'none' as const }
        return { ...arrow, ...solveArrow(arrow, () => undefined) }
      }
    }
  }
  return null
}

/** The parts of a legend that say how it was scaled and styled. */
interface OldLegend {
  readonly background: SceneElement
  readonly title: SceneElement | undefined
  readonly label: SceneElement
  readonly rows: number
  /** Clockwise. The parts here are already turned back. */
  readonly rotation: number
}

function readLegend(parts: readonly SceneElement[]): OldLegend | null {
  const turned = parts.find((e) => e.kind === 'rectangle')
  if (!turned) return null
  const { rotation } = turned
  const turns = rotation ? rotatePatches(parts, centreOf(turned), -rotation) : {}
  const level = parts.map((e) => ({ ...e, ...turns[e.id] }))
  const texts = level.filter((e) => e.kind === 'text')
  const title = texts.find((e) => e.name === legendName)
  const labels = texts.filter((e) => e !== title)
  const background = level.find((e) => e.id === turned.id)!
  return labels[0] ? { background, title, label: labels[0], rows: labels.length, rotation } : null
}

/** How much a legend was stretched each way, going by its first name. */
function scaleOf({ background, label }: OldLegend): Point {
  const y = label.fontSize / labelSize
  const x = (label.x - background.x) / labelLeft
  // The name can have been moved by hand.
  return { x: x > y / 20 && x < y * 20 ? x : y, y }
}

/**
 * A key to the symbols, coverage and links among some elements. Null if there are none. In place of
 * an older one it keeps the size and looks of that, and grows only for what doesn't fit.
 */
export function buildLegend(elements: readonly SceneElement[], corner: Point, oldParts: readonly SceneElement[] = []): SceneElement[] | null {
  const entries = new Map<string, Entry>()
  for (const element of elements) {
    const entry = entryFor(element)
    if (entry && !entries.has(entry.key)) entries.set(entry.key, entry)
  }
  if (entries.size === 0) return null
  const rows = [...entries.values()].sort((a, b) => a.name.localeCompare(b.name))
  const old = readLegend(oldParts)
  const scale = old ? scaleOf(old) : { x: 1, y: 1 }
  const { x, y } = old?.background ?? corner

  const label = (text: string, at: Point, size: number, bold: boolean, like: SceneElement | undefined): SceneElement => {
    const box = createElement('text', { ...at, width: 10, height: 10 }, text)
    const styled = { ...box, text, fontSize: size * scale.y, bold, ...(like && matchStyle(like, box)) }
    const width = Math.ceil(textWidth(text, styled)) + 2
    return { ...styled, width, height: layoutText({ ...styled, width }).box.height }
  }
  /** Stretches a sample like the rest of the legend. */
  const stretched = (sample: SceneElement): SceneElement => {
    const place = (p: Point) => ({ x: x + p.x * scale.x, y: y + p.y * scale.y })
    if (sample.kind !== 'arrow') return { ...sample, ...place(sample), width: sample.width * scale.x, height: sample.height * scale.y }
    const arrow = { ...sample, points: sample.points.map(place) }
    return { ...arrow, ...solveArrow(arrow, () => undefined) }
  }

  const title = { ...label(old?.title?.text ?? legendName, { x: x + padding * scale.x, y: y + padding * scale.y }, titleSize, true, old?.title), name: legendName }
  // Below the title at its usual size, so that every row keeps its place.
  const top = padding + titleSize * lineSpacing + 8
  const contents = rows.flatMap((entry, i) => {
    const rowTop = top + i * rowHeight
    const name = label(entry.name, { x: x + labelLeft * scale.x, y: 0 }, labelSize, false, old?.label)
    return [stretched(entry.sample(padding, rowTop)), { ...name, y: y + (rowTop + iconSize / 2) * scale.y - name.height / 2 }]
  })
  const right = Math.max(...[title, ...contents].filter((e) => e.kind === 'text').map((e) => e.x + e.width))
  const heightFor = (count: number) => (top + count * rowHeight + padding / 2) * scale.y
  // Stretching by hand leaves less room beside the names, which is no reason to get wider.
  const fits = !!old && right - x + (padding / 4) * scale.x <= old.background.width
  const size = {
    width: fits ? old.background.width : right - x + padding * scale.x,
    // Room that was added by hand stays.
    height: heightFor(rows.length) + (old ? Math.max(0, old.background.height - heightFor(old.rows)) : 0)
  }
  const box = createElement('rectangle', { x, y, ...size }, 'Background')
  const background = { ...box, fill: '#FFFFFF', strokeWidth: 1, cornerRadius: 6, ...(old && matchStyle(old.background, box)) }
  const parts = [background, title, ...contents]
  const turns = old?.rotation ? rotatePatches(parts, centreOf(old.background), old.rotation) : {}
  const group = createElement('group', { x: 0, y: 0, width: 0, height: 0 }, legendName)
  return [group, ...parts.map((e) => ({ ...e, ...turns[e.id], parent: group.id }))]
}

export const isLegend = (scene: Scene, id: ElementId) => scene.elements[id]?.kind === 'group' && scene.elements[id].name === legendName
export const sectionAround = (scene: Scene, id: ElementId): ElementId | null => ancestorsOf(scene, id).find((each) => scene.elements[each]!.kind === 'section') ?? null

/**
 * Adds a legend, or replaces an older one. In a section it explains only what's in there, and
 * outside of sections the whole drawing. Null if there's nothing to explain.
 */
export function legendOperations(scene: Scene, section: ElementId | null, old: ElementId | null): { id: ElementId; elements: SceneElement[]; operations: Operation[] } | null {
  const inside = section ? withDescendants(scene, [section]) : scene.order
  const seen = inside.filter((id) => !isHidden(scene, id))
  // Not what's in a legend, because those are only samples.
  const inLegends = new Set(withDescendants(scene, scene.order.filter((id) => isLegend(scene, id))))
  const used = seen.filter((id) => !inLegends.has(id)).map((id) => scene.elements[id]!)
  const page = section && scene.elements[section]!
  const around = page || unionBounds(seen.map((id) => scene.elements[id]!).filter((e) => e.kind !== 'group').map(boundsOf))
  if (!around) return null
  const oldParts = old ? drawablesIn(scene, [old]) : []
  const corner = unionBounds(oldParts.map(boundsOf)) ?? (page ? { x: page.x + 24, y: page.y + 40 } : { x: around.x + around.width + 40, y: around.y })
  const elements = buildLegend(used, corner, oldParts)
  if (!elements) return null
  const removed = old ? removeOperations(scene, [old]) : []
  const count = applyOperations(scene, removed).scene.order.length
  const adds = elements.map((element, i): Operation => ({ type: 'add', element: element.parent === null ? { ...element, parent: section } : element, index: count + i }))
  return { id: elements[0]!.id, elements, operations: [...removed, ...adds] }
}

/** Legends that went into a section, or out of one, explain something else from then on. Says which one each became. */
export function movedLegends(before: Scene, scene: Scene): { operations: Operation[]; became: Map<ElementId, ElementId> } {
  const operations: Operation[] = []
  const became = new Map<ElementId, ElementId>()
  for (const id of scene.order.filter((each) => isLegend(before, each) && isLegend(scene, each))) {
    const section = sectionAround(scene, id)
    const next = section === sectionAround(before, id) ? null : legendOperations(scene, section, id)
    if (!next) continue
    operations.push(...next.operations)
    became.set(id, next.id)
    scene = applyOperations(scene, next.operations).scene
  }
  return { operations, became }
}
