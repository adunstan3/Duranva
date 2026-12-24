import { createElement } from '../../../src/renderer/src/scene/defaults'
import { createMaster } from '../../../src/renderer/src/scene/masters'
import { pageFormats, type Attachment, type ElementKind, type PageFormat, type Point, type Scene, type SceneElement } from '../../../src/renderer/src/scene/model'
import { defaultSettings, type LayerSet } from '../../../src/renderer/src/scene/settings'
import { sceneFromElements } from '../../../src/renderer/src/scene/validate'
import { presets } from '../../../src/renderer/src/library/presets'
import { symbolArt, symbolName } from '../../../src/renderer/src/library/library'
import { layoutText } from '../../../src/renderer/src/text/layout'
import { tableHeight } from '../../../src/renderer/src/text/table'
import { linkStyles } from '../../../src/renderer/src/arrows/links'
import type { LinkType } from '../../../src/renderer/src/scene/model'

export type Patch = Partial<Omit<SceneElement, 'id' | 'kind'>>

export const colours = { blue: '#084A79', sky: '#C1D2DE', green: '#2A7F62', mint: '#CFE8DC', amber: '#F2B632', sand: '#F8E7C0', red: '#C62828', rose: '#F4CFCF', grey: '#5B6670', mist: '#ECEFF2', violet: '#6B4FA0', lilac: '#DDD3EE' }
/** Pairs of a light fill and a dark border. */
export const paints = [
  { fill: colours.sky, stroke: colours.blue },
  { fill: colours.mint, stroke: colours.green },
  { fill: colours.sand, stroke: '#B07A00' },
  { fill: colours.lilac, stroke: colours.violet },
  { fill: colours.rose, stroke: colours.red },
  { fill: colours.mist, stroke: colours.grey }
] as const

/** Puts a drawing together in code, with ordinary elements, so that everything in it can be edited. */
export class Sheet {
  readonly elements: SceneElement[] = []
  private readonly sets: LayerSet[] = []
  private readonly counts = new Map<string, number>()
  private container: string | null = null
  private layerSet: string | null = null

  add(kind: ElementKind, x: number, y: number, width: number, height: number, patch: Patch = {}, label: string = kind): SceneElement {
    const count = (this.counts.get(label) ?? 0) + 1
    this.counts.set(label, count)
    const name = patch.name ?? `${label[0]!.toUpperCase()}${label.slice(1)} ${count}`
    const element = { ...createElement(kind, { x, y, width, height }, name), parent: this.container, layerSet: this.layerSet, ...patch, name }
    this.elements.push(element)
    return element
  }

  box(text: string, x: number, y: number, width = 190, height = 74, patch: Patch = {}): SceneElement {
    return this.add('rectangle', x, y, width, height, { ...paints[0], text, strokeWidth: 2, cornerRadius: 10, fontSize: 18, ...patch }, 'box')
  }

  text(text: string, x: number, y: number, width: number, fontSize = 18, patch: Patch = {}): SceneElement {
    const element = this.add('text', x, y, width, 0, { text, fontSize, ...patch })
    const sized = { ...element, height: layoutText(element).box.height }
    this.elements[this.elements.length - 1] = sized
    return sized
  }

  title(text: string, x = 0, y = -90, width = 1100): SceneElement {
    return this.text(text, x, y, width, 34, { bold: true, textColor: colours.blue, name: 'Title' })
  }

  /** A sticky note that suggests something to try. Notes are left out of exports. */
  tip(text: string, x: number, y: number, width = 230, height = 130): SceneElement {
    return this.add('note', x, y, width, height, { text }, 'note')
  }

  symbol(symbol: string, x: number, y: number, size = 96, text = '', patch: Patch = {}): SceneElement {
    const [, , wide, tall] = symbolArt(symbol)!.viewBox
    const scale = size / Math.max(wide, tall)
    const [width, height] = [wide * scale, tall * scale]
    return this.add('symbol', x - width / 2, y - height / 2, width, height, { symbol, text, fontSize: 16, ...patch }, symbolName(symbol))
  }

  /** What an antenna reaches, around a point. */
  coverage(kind: 'beam' | 'area' | 'rings' | 'jamming', x: number, y: number, range: number, patch: Patch = {}): SceneElement {
    return this.add('coverage', x - range, y - range, range * 2, range * 2, { ...presets[`coverage/${kind}`]!.patch, ...patch }, 'coverage')
  }

  link(from: SceneElement, to: SceneElement, patch: Patch & { link?: LinkType } = {}, isDown = false): SceneElement {
    const [start, end] = isDown ? [{ id: from.id, x: 0.5, y: 1 }, { id: to.id, x: 0.5, y: 0 }] : [sideTowards(from, to), sideTowards(to, from)]
    const points = [pointOn(from, start), pointOn(to, end)]
    return this.add('arrow', 0, 0, 1, 1, { points, path: points, startAttachment: start, endAttachment: end, fontSize: 15, ...linkStyles[patch.link ?? 'plain'].style, ...patch }, 'arrow')
  }

  line(points: readonly Point[], patch: Patch = {}): SceneElement {
    return this.add('arrow', 0, 0, 1, 1, { points, path: points, endHead: 'none', strokeWidth: 2, ...patch }, 'line')
  }

  /** Any shape, from an outline of fractions of its box. */
  shape(outline: string, x: number, y: number, width: number, height: number, patch: Patch = {}): SceneElement {
    return this.add('freeform', x, y, width, height, { outline, strokeWidth: 2, ...patch }, 'shape')
  }

  /** An open or closed line through points, given where they are on the canvas. */
  trace(points: readonly Point[], isClosed: boolean, patch: Patch = {}): SceneElement {
    const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)]
    const [x, y] = [Math.min(...xs), Math.min(...ys)]
    const [width, height] = [Math.max(1, Math.max(...xs) - x), Math.max(1, Math.max(...ys) - y)]
    const at = (p: Point) => `${((p.x - x) / width).toFixed(4)} ${((p.y - y) / height).toFixed(4)}`
    return this.shape(points.map((p, i) => `${i === 0 ? 'M' : 'L'}${at(p)}`).join('') + (isClosed ? 'Z' : ''), x, y, width, height, patch)
  }

  table(cells: readonly (readonly string[])[], x: number, y: number, width: number, patch: Patch = {}): SceneElement {
    const element = this.add('table', x, y, width, 0, { cells, ...patch })
    const sized = { ...element, height: Math.max(tableHeight(element), cells.length * 34) }
    this.elements[this.elements.length - 1] = sized
    return sized
  }

  group(name: string, draw: () => void): void {
    this.within(this.add('group', 0, 0, 0, 0, { name }), draw)
  }

  section(name: string, x: number, y: number, width: number, height: number, draw: () => void, patch: Patch = {}): SceneElement {
    const section = this.add('section', x, y, width, height, { name, ...patch })
    this.within(section, draw)
    return section
  }

  page(name: string, format: PageFormat, x: number, y: number, draw: () => void, patch: Patch = {}): SceneElement {
    const { width, height } = pageFormats[format]
    return this.section(name, x, y, width, height, draw, { format, ...patch })
  }

  /** Repeats a title and page numbers on every page that uses it. */
  master(name: string, format: PageFormat, x: number, y: number): string {
    const { width, height } = pageFormats[format]
    const parts = createMaster(name, { width, height, format }, { x, y })
    this.elements.push(...parts)
    return parts[0]!.id
  }

  /** Everything drawn inside can be shown or hidden together. */
  layer(name: string, draw: () => void, hidden = false): void {
    const id = `set-${this.sets.length + 1}`
    this.sets.push({ id, name, hidden })
    this.layerSet = id
    draw()
    this.layerSet = null
  }

  scene(): Scene {
    return sceneFromElements(this.elements, { ...defaultSettings, layerSets: this.sets })
  }

  private within(container: SceneElement, draw: () => void): void {
    const before = this.container
    this.container = container.id
    draw()
    this.container = before
  }
}

/** The middle of the side that faces another shape. */
function sideTowards(from: SceneElement, to: SceneElement): Attachment {
  const across = to.x + to.width / 2 - from.x - from.width / 2
  const down = to.y + to.height / 2 - from.y - from.height / 2
  const isLevel = Math.abs(across) / (from.width + to.width) > Math.abs(down) / (from.height + to.height)
  return { id: from.id, x: isLevel ? (across > 0 ? 1 : 0) : 0.5, y: isLevel ? 0.5 : down > 0 ? 1 : 0 }
}

const pointOn = (element: SceneElement, { x, y }: Attachment): Point => ({ x: element.x + x * element.width, y: element.y + y * element.height })
