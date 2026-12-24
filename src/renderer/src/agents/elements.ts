import { solveArrow } from '../arrows/solve'
import { linkStyles } from '../arrows/links'
import { symbolArt, symbolName } from '../library/library'
import { presets } from '../library/presets'
import { createElement } from '../scene/defaults'
import type { Bounds } from '../scene/geometry'
import { pageFormats, shapeKinds, type Attachment, type ElementKind, type ElementPatch, type LinkType, type PageFormat, type Point, type Scene, type SceneElement } from '../scene/model'
import { isValid } from '../scene/validate'
import { completePatch } from '../text/layout'

/** What agents can make. Pictures and hand-drawn lines have to come from people. */
export const makeable = [...shapeKinds, 'text', 'note', 'table', 'symbol', 'arrow', 'section'] as const

/** What agents may set directly. The names are the same as inside a drawing. */
const settable = ['name', 'text', 'x', 'y', 'width', 'height', 'rotation', 'fill', 'stroke', 'strokeWidth', 'strokeStyle', 'cornerRadius', 'sides', 'starDepth', 'opacity', 'fontFamily', 'fontSize', 'textColor', 'bold', 'italic', 'underline', 'list', 'align', 'verticalAlign', 'route', 'link', 'startHead', 'endHead', 'beamwidth', 'rings', 'cells', 'hasHeader'] as const
const others = ['id', 'key', 'type', 'from', 'to', 'points', 'symbol', 'format', 'inside']

export type Given = Readonly<Record<string, unknown>>

/** Something that the agent can put right. */
export class AgentError extends Error {}

const round = (value: number) => Math.round(value * 10) / 10
const clipped = (text: string, most: number) => (text.length > most ? `${text.slice(0, most)}…` : text)

/** What an agent sees of an element: only what says something. */
export function describe(scene: Scene, element: SceneElement, withStyle: boolean): object {
  const { id, kind, name, text, parent, x, y, width, height, rotation, locked, hidden } = element
  const end = (attachment: Attachment | null) => (attachment ? { id: attachment.id, name: scene.elements[attachment.id]?.text || scene.elements[attachment.id]?.name } : undefined)
  const isArrow = kind === 'arrow'
  return {
    id,
    type: kind,
    name,
    ...(text && { text: clipped(text, 2000) }),
    ...(kind !== 'group' && { x: round(x), y: round(y), width: round(width), height: round(height) }),
    ...(rotation && { rotation }),
    ...(parent && { inside: parent }),
    ...(element.symbol && { symbol: element.symbol, shows: symbolName(element.symbol) }),
    ...(kind === 'table' && { cells: element.cells }),
    ...(element.equation && { equation: element.equation }),
    ...(isArrow && { from: end(element.startAttachment), to: end(element.endAttachment), startHead: element.startHead, endHead: element.endHead }),
    ...(isArrow && element.link !== 'plain' && { link: element.link }),
    ...(kind === 'coverage' && { beamwidth: element.beamwidth, rings: element.rings }),
    ...(locked && { locked }),
    ...(hidden && { hidden }),
    ...(withStyle && {
      fill: element.fill,
      stroke: element.stroke,
      strokeWidth: element.strokeWidth,
      strokeStyle: element.strokeStyle,
      ...(text && { textColor: element.textColor, fontSize: element.fontSize, bold: element.bold, italic: element.italic, align: element.align })
    })
  }
}

/** Checks what was given, and says what's wrong instead of leaving it out. */
export function patchFrom(given: Given, element: SceneElement): ElementPatch {
  for (const key of Object.keys(given)) {
    if (!(settable as readonly string[]).includes(key) && !others.includes(key)) throw new AgentError(`“${key}” isn't something an element has. Use: ${settable.join(', ')}.`)
  }
  const patch: Record<string, unknown> = {}
  for (const key of settable) {
    const value = given[key]
    if (value === undefined || value === null) continue
    if (!isValid(key, value, element[key])) throw new AgentError(`The ${key} of this ${element.kind} can't be ${JSON.stringify(value)}.${/fill|stroke$|Color/.test(key) ? ' Colours look like #084A79, or transparent for a fill.' : ''}`)
    patch[key] = value
  }
  return patch
}

const defaultSizes: Partial<Record<ElementKind, readonly [number, number]>> = { text: [320, 40], note: [180, 150], table: [480, 160], section: [1280, 720] }

const isPoint = (value: unknown): value is Point => Number.isFinite((value as Point | null)?.x) && Number.isFinite((value as Point | null)?.y)

/** The middle of the side that faces the other end. */
function sideTowards(from: Bounds, to: Bounds, id: string): Attachment {
  const across = to.x + to.width / 2 - from.x - from.width / 2
  const down = to.y + to.height / 2 - from.y - from.height / 2
  const isLevel = Math.abs(across) / (from.width + to.width + 1) > Math.abs(down) / (from.height + to.height + 1)
  return { id, x: isLevel ? (across > 0 ? 1 : 0) : 0.5, y: isLevel ? 0.5 : down > 0 ? 1 : 0 }
}

/** Makes the elements an agent asked for. They can refer to each other by `key`, and to what's there by ID. */
export function elementsFrom(scene: Scene, list: readonly Given[], nextName: (label: string, others: readonly SceneElement[]) => string, start: Point): SceneElement[] {
  const made: SceneElement[] = []
  const byKey = new Map<string, SceneElement>()
  const find = (reference: unknown): SceneElement => {
    const found = byKey.get(String(reference)) ?? scene.elements[String(reference)]
    if (!found) throw new AgentError(`There's no element “${String(reference)}”. Use an ID from read_drawing, or the key of something earlier in this list.`)
    return found
  }
  // Below what's there, one after another, for what has no place of its own.
  let nextY = start.y

  // Arrows last, because they can point at something further down the list.
  for (const given of [...list.filter(({ type }) => type !== 'arrow'), ...list.filter(({ type }) => type === 'arrow')]) {
    const kind = makeable.find((each) => each === given.type)
    if (!kind) throw new AgentError(`“${String(given.type)}” isn't a type. Use one of: ${makeable.join(', ')}.`)
    const parent = given.inside === undefined || given.inside === null ? null : find(given.inside)
    if (parent && parent.kind !== 'section' && parent.kind !== 'group') throw new AgentError('Only sections and groups can have something inside.')
    const base = { parent: parent?.id ?? null }
    let element: SceneElement

    if (kind === 'arrow') {
      const [from, to] = [given.from, given.to].map((end) => (end === undefined || end === null ? null : find(end)))
      const points = Array.isArray(given.points) ? given.points.filter(isPoint).map(({ x, y }) => ({ x, y })) : []
      if (!(from && to) && points.length < 2) throw new AgentError('An arrow needs both “from” and “to”, or at least two “points”.')
      const link = given.link as LinkType | undefined
      const blank = createElement('arrow', { x: 0, y: 0, width: 1, height: 1 }, nextName('arrow', made))
      const arrow = {
        ...blank,
        ...base,
        ...(link && linkStyles[link]?.style),
        ...patchFrom(given, blank),
        points: points.length >= 2 ? points : [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        startAttachment: from && to ? sideTowards(from, to, from.id) : null,
        endAttachment: from && to ? sideTowards(to, from, to.id) : null
      }
      element = { ...arrow, ...solveArrow(arrow, (id) => made.find((each) => each.id === id) ?? scene.elements[id]) }
    } else {
      const page = kind === 'section' && typeof given.format === 'string' ? pageFormats[given.format as PageFormat] : undefined
      if (kind === 'section' && given.format !== undefined && given.format !== 'free' && !page) throw new AgentError(`A section's format is one of: free, ${Object.keys(pageFormats).join(', ')}.`)
      const symbol = kind === 'symbol' ? String(given.symbol) : ''
      const preset = presets[symbol]
      const art = kind === 'symbol' && !preset ? symbolArt(symbol) : null
      if (kind === 'symbol' && !preset && !art) throw new AgentError(`There's no symbol “${symbol}”. Look for one with find_symbols.`)
      let [width, height] = page ? [page.width, page.height] : (defaultSizes[kind] ?? [180, 90])
      if (preset) [width, height] = [preset.width, preset.height]
      if (art) {
        // Symbols keep their proportions, within the size that was asked for.
        const [, , wide, tall] = art.viewBox
        const room = Math.max(Number(given.width) || 0, Number(given.height) || 0) || 96
        const scale = room / Math.max(wide, tall)
        ;[width, height] = [wide * scale, tall * scale]
      }
      const label = symbol ? symbolName(symbol) : kind
      const blank = { ...createElement(preset?.kind ?? kind, { x: 0, y: 0, width, height }, nextName(label, made)), ...preset?.patch, ...(art ? { symbol } : {}) }
      const patch = patchFrom(given, blank)
      const isFixed = page !== undefined || art !== null
      const sized = { ...blank, ...base, ...patch, ...(isFixed ? { width, height } : {}), ...(page ? { format: given.format as PageFormat } : {}), ...(kind === 'section' ? { parent: null } : {}) }
      element = { ...sized, ...completePatch(sized, {}) }
      const isPlaced = patch.x !== undefined && patch.y !== undefined
      if (!isPlaced) {
        element = { ...element, x: patch.x ?? start.x, y: patch.y ?? nextY }
        if (patch.y === undefined) nextY += element.height + 40
      }
    }
    made.push(element)
    if (typeof given.key === 'string') byKey.set(given.key, element)
  }
  return made
}
