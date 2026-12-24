import type { ArrowHead, Point } from '../scene/model'
import { calculate, namedColours, readOptions, type Option } from './syntax'

export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number]
export const unmoved: Matrix = [1, 0, 0, 1, 0, 0]
export const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
]
/** Without the shift, for distances and directions. */
export const turned = (m: Matrix, { x, y }: Point): Point => ({ x: m[0] * x + m[2] * y, y: m[1] * x + m[3] * y })
export const moved = (m: Matrix, p: Point): Point => {
  const { x, y } = turned(m, p)
  return { x: x + m[4], y: y + m[5] }
}

/** `current` is whatever `color` says. */
type Paint = string | 'current' | null

/** Everything that settings can change, for a path and for a node. Distances are in centimetres. */
export interface Style {
  readonly colour: string
  readonly draw: Paint
  readonly fill: Paint
  readonly text: Paint
  readonly lineWidth: number
  readonly dash: 'solid' | 'dashed' | 'dotted'
  readonly opacity: number
  readonly fillOpacity: number
  readonly rounded: number
  readonly start: ArrowHead
  readonly end: ArrowHead
  /** What > stands for. */
  readonly tip: ArrowHead
  readonly matrix: Matrix
  readonly unitX: Point
  readonly unitY: Point
  readonly font: string
  readonly shape: string
  readonly sides: number
  readonly minimumWidth: number
  readonly minimumHeight: number
  readonly innerX: number
  readonly innerY: number
  readonly textWidth: number | null
  readonly align: 'left' | 'center' | 'right' | null
  readonly anchor: string
  /** Which side of something it's on, such as `above right`. */
  readonly side: string | null
  readonly beside: string | null
  readonly gap: Point | null
  readonly nodeDistance: Point
  readonly rotate: number
  readonly position: number | null
  readonly auto: 'left' | 'right' | null
  readonly at: string | null
  readonly name: string | null
  readonly labels: readonly string[]
  readonly fit: string | null
  readonly bend: number
  readonly out: number | null
  readonly in: number | null
  readonly looseness: number
  readonly radius: Point | null
  readonly angles: { readonly start?: number; readonly end?: number; readonly delta?: number }
  readonly step: number
  readonly isSmooth: boolean
  readonly isClosedPlot: boolean
}

const point = 2.54 / 72.27
export const plainStyle: Style = {
  colour: '#000000', draw: null, fill: null, text: 'current', lineWidth: 0.4 * point, dash: 'solid', opacity: 1, fillOpacity: 1, rounded: 0, start: 'none', end: 'none', tip: 'open',
  matrix: unmoved, unitX: { x: 1, y: 0 }, unitY: { x: 0, y: 1 }, font: '', shape: 'rectangle', sides: 5, minimumWidth: 0, minimumHeight: 0, innerX: 3.333 * point, innerY: 3.333 * point, textWidth: null, align: null,
  anchor: 'center', side: null, beside: null, gap: null, nodeDistance: { x: 1, y: 1 }, rotate: 0, position: null, auto: null, at: null, name: null, labels: [], fit: null, bend: 0, out: null, in: null, looseness: 1, radius: null, angles: {}, step: 1, isSmooth: false, isClosedPlot: false
}

const widths: Readonly<Record<string, number>> = { 'ultra thin': 0.1, 'very thin': 0.2, thin: 0.4, semithick: 0.6, thick: 0.8, 'very thick': 1.2, 'ultra thick': 1.6 }
const positions: Readonly<Record<string, number>> = { midway: 0.5, 'near start': 0.25, 'near end': 0.75, 'very near start': 0.125, 'very near end': 0.875, 'at start': 0, 'at end': 1 }
/** Shapes from the libraries, as the closest one here. */
const shapes: Readonly<Record<string, string>> = { rectangle: 'rectangle', circle: 'circle', ellipse: 'ellipse', diamond: 'diamond', 'regular polygon': 'polygon', star: 'star', coordinate: 'coordinate', 'isosceles triangle': 'triangle', 'rounded rectangle': 'pill' }
const roughShapes = ['trapezium', 'cylinder', 'cloud', 'signal', 'tape', 'semicircle', 'kite', 'dart', 'circular sector', 'rectangle split', 'ellipse split', 'circle split', 'chamfered rectangle', 'single arrow', 'double arrow', 'starburst', 'cross out', 'strike out', 'forbidden sign']
/** These make no difference here, or hardly any. */
const harmless = /^(?:line cap|line join|cap|join|miter limit|outer sep|outer xsep|outer ysep|on grid|baseline|remember picture|overlay|transform shape|nonzero rule|even odd rule|use as bounding box|text height|text depth|tension|samples|domain|variable|node contents|text opacity|draw opacity|every .*|shorten <|shorten >|help lines|local bounding box|execute at .*|behind path|double distance|aspect|shape aspect|shape border rotate|star point ratio|star point height|minimum layer|inner frame .*|background rectangle|show background rectangle|on background layer|sloped|allow upside down|z|pattern color|dash phase|radius|cells|ampersand replacement|font|spy .*|scale line widths|trim left|trim right|smooth cycle|sharp plot)$/

const sidePattern = /^(above|below)?(?: ?(left|right))?(?: of)?$/

function tipFrom(text: string, usual: ArrowHead): ArrowHead | null {
  const name = text.replace(/\[[^\]]*\]/g, '').replace(/[{}]/g, '').trim()
  if (name === '') return 'none'
  if (/^[<>]+$/.test(name)) return usual
  if (/latex|stealth|triangle|kite/i.test(name)) return 'triangle'
  if (/^(?:to|straight barb|computer modern rightarrow|classical tikz rightarrow|implies|angle \d+|arc barb|hooks|rays|tee barb)$/i.test(name)) return 'open'
  if (/^(?:o|\*|circle|square|diamond|rectangle)$/i.test(name)) return 'circle'
  if (/^(?:\||bar|\[|\]|bracket)$/i.test(name)) return 'bar'
  return null
}

/** The two ends of an arrow setting such as `<->` or `-{Latex[length=3mm]}`. */
function tipsFrom(key: string, usual: ArrowHead): { start: ArrowHead; end: ArrowHead } | null {
  let depth = 0
  for (let i = 0; i < key.length; i++) {
    if ('{['.includes(key[i]!)) depth++
    else if ('}]'.includes(key[i]!)) depth--
    else if (key[i] === '-' && depth === 0) {
      const [start, end] = [tipFrom(key.slice(0, i), usual), tipFrom(key.slice(i + 1), usual)]
      return start && end ? { start, end } : null
    }
  }
  return null
}

/** Knows the colours and styles that the code defines, and works out settings. */
export class StyleReader {
  readonly styles = new Map<string, string>()
  readonly colours = new Map<string, string>()

  constructor(
    private readonly skip: (what: string) => void,
    private readonly pointAt: (text: string, style: Style) => Point
  ) {}

  /** Mixes such as `blue!20` and `red!50!black`. Null if it isn't a colour. */
  colour(text: string): string | null {
    const [first, ...mixes] = text.trim().replace(/^-/, '').split('!').map((part) => part.trim())
    let mixed = this.colours.get(first!) ?? namedColours[first!]
    if (!mixed) return null
    for (let i = 0; i < mixes.length; i += 2) {
      const share = Number(mixes[i]) / 100
      const other = i + 1 < mixes.length ? (this.colours.get(mixes[i + 1]!) ?? namedColours[mixes[i + 1]!]) : '#FFFFFF'
      if (!Number.isFinite(share) || !other) return null
      mixed = mixColours(mixed, other, share)
    }
    return mixed
  }

  define(name: string, model: string, value: string): void {
    const numbers = value.split(',').map(Number)
    const hex = (parts: number[]) => `#${parts.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
    const three = [0, 1, 2].map((i) => numbers[i] ?? 0)
    if (model === 'HTML' && /^[0-9a-f]{6}$/i.test(value.trim())) this.colours.set(name, `#${value.trim().toUpperCase()}`)
    else if (numbers.some((n) => !Number.isFinite(n))) this.skip(`the colour “${name}”`)
    else if (model === 'RGB') this.colours.set(name, hex(three))
    else if (model === 'rgb') this.colours.set(name, hex(three.map((n) => n * 255)))
    else if (model === 'gray') this.colours.set(name, hex([0, 1, 2].map(() => numbers[0]! * 255)))
    else if (model === 'cmyk') this.colours.set(name, hex(three.map((n) => 255 * (1 - n) * (1 - (numbers[3] ?? 0)))))
    else this.skip(`the colour “${name}”`)
  }

  /** `depth` stops styles that use themselves. */
  apply(style: Style, options: string | readonly Option[], depth = 0): Style {
    let next = style
    for (const { key, value } of typeof options === 'string' ? readOptions(options) : options) next = { ...next, ...this.changes(next, key.replace(/^\/tikz\//, ''), value, depth) }
    return next
  }

  private changes(style: Style, key: string, value: string | null, depth: number): Partial<Style> {
    const defined = /^(.*?)\/\.(style|append style|prefix style)(?: 2 args)?$/.exec(key)
    if (defined) {
      const [, name, how] = defined
      const old = this.styles.get(name!)
      this.styles.set(name!, how === 'style' || !old ? (value ?? '') : how === 'append style' ? `${old}, ${value ?? ''}` : `${value ?? ''}, ${old}`)
      return {}
    }
    const own = this.styles.get(key)
    if (own !== undefined && depth < 20) return this.apply(style, own.replaceAll('#1', value ?? ''), depth + 1)

    const amount = (usual: number): number => {
      const found = value === null ? null : calculate(value)
      // TikZ reads bare numbers as points for sizes.
      return found ? (found.hasUnit ? found.value : found.value * point) : usual
    }
    const number = (usual: number) => (value === null ? usual : (calculate(value)?.value ?? usual))
    const paint = (usual: Paint): Paint => {
      if (value === null) return 'current'
      if (value === 'none') return null
      if (value === '.') return 'current'
      const found = this.colour(value)
      if (!found) this.skip(`the colour “${value}”`)
      return found ?? usual
    }
    const vector = (usual: number): Point | null => {
      const [down, across] = (value ?? '').split(/\s+and\s+/)
      const read = (text: string | undefined) => {
        const found = text ? calculate(text.replace(/\s+of\s.*$/, '')) : null
        return found ? found.value : null
      }
      const first = read(down) ?? usual
      return { x: read(across) ?? first, y: first }
    }
    const along = (matrix: Matrix): Partial<Style> => ({ matrix: multiply(style.matrix, matrix) })

    const line = widths[key]
    if (line !== undefined && value === null) return { lineWidth: line * point }
    if (positions[key] !== undefined) return { position: positions[key] }
    const shape = shapes[key === 'shape' ? (value ?? '') : value === null ? key : '']
    if (shape) return { shape }
    if (roughShapes.includes(key === 'shape' ? (value ?? '') : key)) {
      this.skip(`the shape of a ${value ?? key}`)
      return { shape: 'rectangle' }
    }
    const side = sidePattern.exec(key)
    if (side && (side[1] || side[2])) {
      const name = [side[1], side[2]].filter(Boolean).join(' ')
      const other = key.endsWith(' of') ? value : (/(?:^|\s)of\s+(.+)$/.exec(value ?? '')?.[1] ?? null)
      if (key.endsWith(' of')) return { side: name, beside: other!, gap: null, position: style.position }
      const distance = value?.replace(/(?:^|\s+)of\s+.+$/, '').trim()
      const read = distance ? distance.split(/\s+and\s+/).map((part) => calculate(part)) : []
      // Beside a node, a bare number is in centimetres. Beside a point, it's in points.
      const size = (found: (typeof read)[number] | undefined) => (found ? (found.hasUnit || other ? found.value : found.value * point) : null)
      const [first, second] = [size(read[0]), size(read[1])]
      return { side: name, beside: other?.replace(/[()]/g, '') ?? null, gap: first === null ? null : { x: second ?? first, y: first } }
    }

    switch (key) {
      case 'color': {
        const colour = this.colour(value ?? '')
        if (!colour) this.skip(`the colour “${value ?? ''}”`)
        return colour ? { colour } : {}
      }
      case 'draw': return { draw: paint(style.draw) }
      case 'fill': return { fill: paint(style.fill) }
      case 'text': return { text: paint(style.text) }
      case 'top color': case 'ball color': case 'inner color': case 'left color':
        this.skip('colour gradients')
        return { fill: paint(style.fill) }
      case 'bottom color': case 'outer color': case 'right color': case 'middle color': case 'shading': case 'shade': return {}
      case 'pattern':
        this.skip('patterns')
        return { fill: 'current', fillOpacity: 0.25 }
      case 'opacity': return { opacity: number(1) }
      case 'fill opacity': return { fillOpacity: number(1) }
      case 'transparent': return { opacity: 0 }
      case 'semitransparent': return { opacity: 0.5 }
      case 'nearly transparent': return { opacity: 0.25 }
      case 'nearly opaque': return { opacity: 0.75 }
      case 'line width': return { lineWidth: amount(style.lineWidth) }
      case 'solid': return { dash: 'solid' }
      case 'dashed': case 'densely dashed': case 'loosely dashed': case 'dash dot': case 'dashdotted': return { dash: 'dashed' }
      // Dashes without a length are dots.
      case 'dash pattern': return { dash: /^\s*on\s+0(?:\.0+)?(?![\d.])/.test(value ?? '') ? 'dotted' : 'dashed' }
      case 'dotted': case 'densely dotted': case 'loosely dotted': return { dash: 'dotted' }
      case 'help lines': return { colour: '#808080', lineWidth: 0.2 * point }
      case 'rounded corners': return { rounded: amount(4 * point) }
      case 'sharp corners': return { rounded: 0 }
      case 'arrows': {
        const tips = tipsFrom(value ?? '', style.tip)
        return tips ?? {}
      }
      case '>': return { tip: tipFrom(value ?? '', 'open') ?? 'triangle' }
      case 'shift': {
        const by = this.pointAt((value ?? '').trim().replace(/^\(|\)$/g, ''), { ...style, matrix: unmoved })
        return along([1, 0, 0, 1, by.x, by.y])
      }
      case 'xshift': return along([1, 0, 0, 1, amount(0), 0])
      case 'yshift': return along([1, 0, 0, 1, 0, amount(0)])
      case 'scale': return along([number(1), 0, 0, number(1), 0, 0])
      case 'xscale': return along([number(1), 0, 0, 1, 0, 0])
      case 'yscale': return along([1, 0, 0, number(1), 0, 0])
      case 'xslant': return along([1, 0, number(0), 1, 0, 0])
      case 'yslant': return along([1, number(0), 0, 1, 0, 0])
      case 'rotate': return { ...along(rotation(number(0))), rotate: style.rotate + number(0) }
      case 'rotate around': {
        const [angle, centre] = splitOnce(value ?? '', ':')
        const p = this.pointAt(centre.trim().replace(/^\(|\)$/g, ''), { ...style, matrix: unmoved })
        return along(multiply(multiply([1, 0, 0, 1, p.x, p.y], rotation(calculate(angle)?.value ?? 0)), [1, 0, 0, 1, -p.x, -p.y]))
      }
      case 'x': case 'y': {
        const text = value ?? ''
        const found = calculate(text)
        const unit = text.trim().startsWith('(') && text.includes(',') ? this.pointAt(text.trim().slice(1, -1), { ...style, matrix: unmoved }) : key === 'x' ? { x: found?.value ?? 1, y: 0 } : { x: 0, y: found?.value ?? 1 }
        return key === 'x' ? { unitX: unit } : { unitY: unit }
      }
      case 'font': case 'node font': return { font: value ?? '' }
      case 'regular polygon sides': case 'star points': return { sides: Math.max(3, Math.round(number(5))) }
      case 'minimum width': return { minimumWidth: amount(0) }
      case 'minimum height': return { minimumHeight: amount(0) }
      case 'minimum size': return { minimumWidth: amount(0), minimumHeight: amount(0) }
      case 'inner sep': return { innerX: amount(style.innerX), innerY: amount(style.innerY) }
      case 'inner xsep': return { innerX: amount(style.innerX) }
      case 'inner ysep': return { innerY: amount(style.innerY) }
      case 'text width': return { textWidth: amount(0) || null }
      case 'text centered': return { align: 'center' }
      case 'text ragged': case 'text justified': return { align: 'left' }
      case 'align': return { align: /right/.test(value ?? '') && !/flush left/.test(value ?? '') ? (value === 'right' || value === 'flush right' ? 'right' : 'left') : /center/.test(value ?? '') ? 'center' : 'left' }
      case 'anchor': return { anchor: value ?? 'center', side: null }
      case 'centered': return { anchor: 'center', side: null }
      case 'node distance': return { nodeDistance: vector(1) ?? style.nodeDistance }
      case 'pos': return { position: number(0.5) }
      case 'auto': return { auto: value === 'right' ? 'right' : 'left' }
      case 'swap': case '\'': return { auto: style.auto === 'right' ? 'left' : 'right' }
      case 'at': return { at: (value ?? '').trim().replace(/^\(|\)$/g, '') }
      case 'name': return { name: value }
      case 'alias': return {}
      case 'label': case 'pin': return { labels: [...style.labels, value ?? ''] }
      case 'fit': return { fit: value }
      case 'bend left': return { bend: number(30) }
      case 'bend right': return { bend: -number(30) }
      case 'out': return { out: number(0) }
      case 'in': return { in: number(180) }
      case 'looseness': return { looseness: number(1) }
      case 'loop': case 'loop above': case 'loop below': case 'loop left': case 'loop right':
        this.skip('loops')
        return {}
      case 'radius': return { radius: { x: this.length(value, style, 'x'), y: this.length(value, style, 'y') } }
      case 'x radius': return { radius: { x: this.length(value, style, 'x'), y: style.radius?.y ?? 0 } }
      case 'y radius': return { radius: { x: style.radius?.x ?? 0, y: this.length(value, style, 'y') } }
      case 'start angle': return { angles: { ...style.angles, start: number(0) } }
      case 'end angle': return { angles: { ...style.angles, end: number(0) } }
      case 'delta angle': return { angles: { ...style.angles, delta: number(0) } }
      case 'step': return { step: number(1) }
      case 'smooth': return { isSmooth: true }
      case 'smooth cycle': return { isSmooth: true, isClosedPlot: true }
      case 'double': case 'decorate': case 'decoration': case 'drop shadow': case 'copy shadow': case 'postaction': case 'preaction':
        this.skip(key === 'double' ? 'double lines' : key.includes('shadow') ? 'shadows' : 'decorations along lines')
        return {}
    }
    if (harmless.test(key)) return {}
    const tips = value === null ? tipsFrom(key, style.tip) : null
    if (tips) return tips
    const colour = value === null ? this.colour(key) : null
    if (colour) return { colour }
    this.skip(`the setting “${key}”`)
    return {}
  }

  /** A radius, which stretches with the picture if it has no unit. */
  length(text: string | null, style: Style, axis: 'x' | 'y'): number {
    const found = text === null ? null : calculate(text)
    if (!found) return 0
    return found.hasUnit ? found.value : found.value * (axis === 'x' ? Math.hypot(style.unitX.x, style.unitX.y) : Math.hypot(style.unitY.x, style.unitY.y))
  }
}

export const rotation = (degrees: number): Matrix => {
  const angle = (degrees * Math.PI) / 180
  return [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0]
}

export function splitOnce(text: string, sign: string): [string, string] {
  const at = text.indexOf(sign)
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + sign.length)]
}

/** `share` is how much of the first one there is, from 0 to 1. */
export function mixColours(first: string, second: string, share: number): string {
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  return `#${[0, 1, 2].map((i) => Math.round(part(first, i) * share + part(second, i) * (1 - share)).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}
