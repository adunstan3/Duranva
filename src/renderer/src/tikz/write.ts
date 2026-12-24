import { drawArrow } from '../arrows/drawing'
import { typeset } from '../equations/typeset'
import { symbolArea, type ExportTarget } from '../export/targets'
import { readPath } from '../import/svgPath'
import { centreOf, rotatePoint, type Bounds, type Point } from '../scene/geometry'
import type { ArrowHead, ElementId, SceneElement } from '../scene/model'
import { cornersOf, coveragePaths, scaledOutline, simplestKind } from '../scene/outline'
import { readableOn } from '../scene/settings'
import { layoutText } from '../text/layout'
import { markingBands } from '../text/marking'
import { layoutTable } from '../text/table'
import { escapeWords } from './words'

export interface TikzOptions {
  /** A document that can be typeset by itself, instead of a part for another one. */
  readonly isWhole: boolean
  /** Makes each picture as wide as the text around it. */
  readonly fitsWidth: boolean
}
/** Takes a library symbol apart, which needs a browser. */
export type SymbolParts = (symbol: SceneElement, area: Bounds) => Promise<readonly SceneElement[]>

export const libraries = 'arrows.meta, patterns, shapes.geometric'
const packages = '\\usepackage{amsmath, tikz}'

const centimetres = 2.54 / 96
const points = 72.27 / 96
/** Without zeros that say nothing. */
const plain = (value: number, digits: number) => String(Number(value.toFixed(digits)) || 0)
const cm = (pixels: number) => `${plain(pixels * centimetres, 2)}cm`
const pt = (pixels: number) => `${plain(pixels * points, 2)}pt`

const heads: Record<ArrowHead, string> = { none: '', triangle: 'Latex', open: 'Straight Barb', circle: 'Circle', bar: 'Bar' }
const anchorNames: Record<string, string> = { '0.5 0': 'north', '0.5 1': 'south', '0 0.5': 'west', '1 0.5': 'east' }
const nodeShapes: Partial<Record<SceneElement['kind'], string>> = { rectangle: 'rectangle', ellipse: 'ellipse', diamond: 'diamond', note: 'rectangle' }

class PictureWriter {
  readonly lines: string[] = []
  private readonly colours = new Map<string, string>()
  private readonly names = new Map<ElementId, string>()
  private readonly taken = new Set<string>()
  private readonly byId: ReadonlyMap<ElementId, SceneElement>

  constructor(
    private readonly target: ExportTarget,
    private readonly partsOf: SymbolParts
  ) {
    this.byId = new Map(target.elements.map((e) => [e.id, e]))
  }

  private colour(hex: string): string {
    const code = hex.slice(1).toUpperCase()
    if (code === '000000') return 'black'
    if (code === 'FFFFFF') return 'white'
    this.colours.set(code, `c${code}`)
    return `c${code}`
  }

  private at({ x, y }: Point): string {
    const { bounds } = this.target
    return `(${plain((x - bounds.x) * centimetres, 2)}, ${plain((bounds.y + bounds.height - y) * centimetres, 2)})`
  }

  /** A name that's easy to recognise, from the words in the shape. */
  private nameFor({ id, text, name }: SceneElement): string {
    const base = (text || name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').slice(0, 4).join(' ').slice(0, 30).trim() || 'shape'
    let free = base
    for (let i = 2; this.taken.has(free); i++) free = `${base} ${i}`
    this.taken.add(free)
    this.names.set(id, free)
    return free
  }

  private line({ stroke, strokeWidth, strokeStyle }: Pick<SceneElement, 'stroke' | 'strokeWidth' | 'strokeStyle'>): string[] {
    if (strokeWidth === 0 || stroke === 'transparent') return []
    return [`draw=${this.colour(stroke)}`, `line width=${pt(strokeWidth)}`, ...(strokeStyle === 'solid' ? [] : [strokeStyle])]
  }

  private look(element: SceneElement): string[] {
    const { fill, opacity } = element
    return [...this.line(element), ...(fill === 'transparent' ? [] : [`fill=${this.colour(fill)}`]), ...(opacity < 1 ? [`opacity=${plain(opacity, 2)}`] : [])]
  }

  private letters({ fontSize, bold, italic, textColor }: Pick<SceneElement, 'fontSize' | 'bold' | 'italic' | 'textColor'>): string[] {
    const size = fontSize * points
    const font = `\\sffamily${bold ? '\\bfseries' : ''}${italic ? '\\itshape' : ''}\\fontsize{${plain(size, 2)}}{${plain(size * 1.2, 1)}}\\selectfont`
    return [`font=${font}`, ...(textColor === '#000000' ? [] : [`text=${this.colour(textColor)}`])]
  }

  private words({ text, list, underline }: Pick<SceneElement, 'text'> & Partial<Pick<SceneElement, 'list' | 'underline'>>): string {
    let number = 1
    const marked = list && list !== 'none' ? text.split('\n').map((line) => (line.trim() ? `${list === 'number' ? `${number++}.` : '•'} ${line}` : line)).join('\n') : text
    const escaped = escapeWords(marked)
    return underline ? escaped.split(' \\\\ ').map((line) => `\\underline{${line}}`).join(' \\\\ ') : escaped
  }

  /** SVG paths in canvas positions, as one TikZ path. */
  private path(d: string, options: readonly string[]): void {
    let written = ''
    for (const { type, points: to } of readPath(d)) {
      const [a, b, c] = to.map((p) => this.at(p))
      if (type === 'Z') written += ' -- cycle'
      else if (type === 'M') written += `${written && '\n    '}${a}`
      else if (type === 'L') written += ` -- ${a}`
      else written += ` .. controls ${a} and ${b} .. ${c}`
    }
    if (written) this.lines.push(`\\path[${options.join(', ')}] ${written};`)
  }

  private turn(element: SceneElement): string[] {
    const { rotation } = element
    return rotation ? [`rotate around={${plain(-rotation, 2)}:${this.at(centreOf(element))}}`] : []
  }

  /** Words in a box of their own. The rest is where they were laid out. */
  private label(element: SceneElement, box: Bounds, extra: readonly string[] = []): void {
    const { text, align, rotation, kind } = element
    if (!text) return
    const middle = kind === 'arrow' ? centreOf(box) : rotatePoint(centreOf(box), centreOf(element), rotation)
    const options = [...this.letters(element), `text width=${cm(box.width)}`, `align=${align}`, 'inner sep=0pt', ...(rotation && kind !== 'arrow' ? [`rotate=${plain(-rotation, 2)}`] : []), ...extra]
    this.lines.push(`\\node[${options.join(', ')}] at ${this.at(middle)} {${this.words(element)}};`)
  }

  /** A shape as a node, so that arrows can hold on to it. */
  private node(element: SceneElement, shape: string): void {
    const { width, height, rotation, cornerRadius, kind, align, text, verticalAlign } = element
    const { box } = layoutText(element)
    const isInside = text !== '' && verticalAlign === 'middle' && kind !== 'note'
    const options = [
      shape,
      ...this.look(element),
      `minimum width=${cm(width)}`,
      `minimum height=${cm(height)}`,
      'inner sep=0pt',
      'outer sep=0pt',
      ...(kind === 'rectangle' && cornerRadius > 0 ? [`rounded corners=${pt(cornerRadius)}`] : []),
      ...(rotation ? [`rotate=${plain(-rotation, 2)}`] : []),
      ...(isInside ? [...this.letters(element), `text width=${cm(box.width)}`, `align=${align}`] : [])
    ]
    const name = this.nameFor(element)
    this.lines.push(`\\node[${options.join(', ')}] (${name}) at ${this.at(centreOf(element))} {${isInside ? this.words(element) : ''}};`)
    if (!isInside) this.label(element, box)
  }

  private arrow(element: SceneElement): void {
    const { path, route, link, startHead, endHead, stroke, opacity, startAttachment, endAttachment, text } = element
    if (path.length < 2) return
    const faded = opacity < 1 ? [`opacity=${plain(opacity, 2)}`] : []
    if (link !== 'plain') {
      // Bolts and waves have too many corners for a head that TikZ places by itself.
      const { line, heads: drawn } = drawArrow(element)
      this.path(line, [...this.line(element), ...faded])
      for (const { d, filled } of drawn) this.path(d, filled ? [`fill=${this.colour(stroke)}`, ...faded] : [...this.line({ ...element, strokeStyle: 'solid' }), ...faded])
      return this.label(element, layoutText(element).box)
    }
    const tips = startHead === 'none' && endHead === 'none' ? [] : [`${heads[startHead] && `{${heads[startHead]}}`}-${heads[endHead] && `{${heads[endHead]}}`}`]
    const options = [...tips, ...this.line(element), ...(route === 'elbow' ? ['rounded corners=6pt'] : []), ...faded]
    const end = (attachment: SceneElement['startAttachment'], point: Point) => {
      const name = attachment && this.names.get(attachment.id)
      const side = attachment && anchorNames[`${plain(attachment.x, 3)} ${plain(attachment.y, 3)}`]
      return name && side && !this.byId.get(attachment.id)!.rotation ? `(${name}.${side})` : this.at(point)
    }
    const [from, to] = [end(startAttachment, path[0]!), end(endAttachment, path.at(-1)!)]
    const isStraight = path.length === 2
    const label = isStraight && text ? ` node[midway, fill=white, inner sep=2pt, align=${element.align}, ${this.letters(element).join(', ')}] {${this.words(element)}}` : ''
    if (route === 'curved' && path.length > 8) {
      const step = (path.length - 1) / 8
      const through = Array.from({ length: 7 }, (_, i) => this.at(path[Math.round((i + 1) * step)]!))
      this.lines.push(`\\draw[${options.join(', ')}] plot[smooth, tension=0.6] coordinates {${[from, ...through, to].join(' ')}};`)
    } else {
      this.lines.push(`\\draw[${options.join(', ')}] ${[from, ...path.slice(1, -1).map((p) => this.at(p))].join(' -- ')} --${label} ${to};`)
    }
    if (!isStraight) this.label(element, layoutText(element).box)
  }

  private table(element: SceneElement): void {
    const { cells, padding } = layoutTable(element)
    for (const { box, text, style } of cells) {
      const { align } = style
      const options = ['rectangle', ...this.look(style), `minimum width=${cm(box.width)}`, `minimum height=${cm(box.height)}`, 'inner sep=0pt', 'outer sep=0pt', ...this.letters(style), `text width=${cm(box.width - padding.x * 2)}`, `align=${align}`]
      this.lines.push(`\\node[${options.join(', ')}] at ${this.at(centreOf(box))} {${this.words({ text })}};`)
    }
  }

  private async symbol(element: SceneElement): Promise<void> {
    const parts = await this.partsOf({ ...element, text: '', rotation: 0 }, symbolArea(element))
    const turn = this.turn(element)
    this.lines.push(`% ${element.name.replace(/\s+/g, ' ')}`, `\\begin{scope}${turn.length > 0 ? `[${turn.join(', ')}]` : ''}`)
    for (const part of parts) await this.add(part)
    this.lines.push('\\end{scope}')
    this.label(element, layoutText(element).box)
  }

  private equation(element: SceneElement): boolean {
    const { equation, height, rotation, fill } = element
    let drawing
    try {
      drawing = typeset(equation)
    } catch {
      return false
    }
    const size = (height / drawing.height) * points
    const options = [`font=\\fontsize{${plain(size, 2)}}{${plain(size * 1.2, 1)}}\\selectfont`, ...(fill === '#000000' || fill === 'transparent' ? [] : [`text=${this.colour(fill)}`]), 'inner sep=0pt', ...(rotation ? [`rotate=${plain(-rotation, 2)}`] : [])]
    this.lines.push(`\\node[${options.join(', ')}] at ${this.at(centreOf(element))} {$\\displaystyle ${equation.replace(/\s+/g, ' ').trim()}$};`)
    return true
  }

  async add(element: SceneElement): Promise<void> {
    const { kind, fill, strokeWidth, stroke, name, opacity } = element
    if (kind === 'group') return
    if (kind === 'arrow') return this.arrow(element)
    if (kind === 'table') return this.table(element)
    if (kind === 'symbol') return this.symbol(element)
    if (kind === 'section') {
      // Paper is white already.
      if ((fill !== '#FFFFFF' && fill !== 'transparent') || strokeWidth > 0) this.path(boxPath(element), this.look(element))
      return
    }
    if (kind === 'text') {
      if (fill !== 'transparent' || strokeWidth > 0) this.path(boxPath(element), [...this.look(element), ...this.turn(element)])
      return this.label(element, layoutText(element).box)
    }
    if (kind === 'image') {
      this.lines.push(`% “${name.replace(/\s+/g, ' ')}” is a picture. Put its file next to this one and use \\includegraphics here.`)
      this.path(boxPath(element), ['draw=gray', 'dashed', ...this.turn(element)])
      return this.label(element, layoutText(element).box)
    }
    if (kind === 'coverage') {
      const { edge, rings } = coveragePaths(element)
      const shade = element.pattern === 'hatched' ? [`pattern=north east lines`, `pattern color=${this.colour(stroke)}`] : fill === 'transparent' ? [] : [`fill=${this.colour(fill)}`, `fill opacity=${plain(opacity * 0.35, 2)}`]
      const line = this.line(element)
      this.path(edge, [...shade, ...line, ...(opacity < 1 ? [`draw opacity=${plain(opacity, 2)}`] : []), ...this.turn(element)])
      if (rings) this.path(rings, [...line, ...this.turn(element)])
      this.lines.push(`\\fill[${this.colour(stroke)}] ${this.at(centreOf(element))} circle[radius=${pt(Math.max(3, strokeWidth * 1.5))}];`)
      return this.label(element, layoutText(element).box)
    }
    if (element.equation && this.equation(element)) return
    const shape = nodeShapes[simplestKind(element)]
    if (shape) return this.node(element, shape)
    const corners = cornersOf(element)
    const d = kind === 'freeform' ? scaledOutline(element) : `M${corners.map((p) => `${p.x} ${p.y}`).join('L')}Z`
    this.path(d, [...this.look(element), ...(element.equation ? ['nonzero rule'] : []), ...this.turn(element)])
    this.label(element, layoutText(element).box)
  }

  async write(): Promise<string[]> {
    const { elements, marking, bounds } = this.target
    for (const element of elements) await this.add(element)
    if (marking) {
      const { text, fontSize, bands } = markingBands(marking, bounds)
      const letters = this.letters({ fontSize, bold: true, italic: false, textColor: readableOn(marking.colour).toUpperCase() })
      for (const band of bands) {
        const options = [`fill=${this.colour(marking.colour)}`, `minimum width=${cm(band.width)}`, `minimum height=${cm(band.height)}`, 'inner sep=0pt', ...letters]
        this.lines.push(`\\node[${options.join(', ')}] at ${this.at(centreOf(band))} {${escapeWords(text)}};`)
      }
    }
    const colours = [...this.colours].map(([code, name]) => `\\definecolor{${name}}{HTML}{${code}}`)
    return ['\\begin{tikzpicture}', ...[...colours, ...this.lines].map((line) => `  ${line}`), '\\end{tikzpicture}']
  }
}

const boxPath = ({ x, y, width, height }: Bounds) => `M${x} ${y}L${x + width} ${y}L${x + width} ${y + height}L${x} ${y + height}Z`

/** The TikZ code for some pictures, which LaTeX documents can hold instead of image files. */
export async function writeTikz(targets: readonly ExportTarget[], { isWhole, fitsWidth }: TikzOptions, partsOf: SymbolParts): Promise<string> {
  const pictures: string[] = []
  for (const target of targets) {
    const lines = await new PictureWriter(target, partsOf).write()
    // A document of its own is as wide as its picture.
    const placed = fitsWidth && !isWhole ? ['\\resizebox{\\linewidth}{!}{%', ...lines, '}'] : lines
    pictures.push([`% ${target.name.replace(/\s+/g, ' ')}`, ...placed].join('\n'))
  }
  const body = pictures.join('\n\n')
  return isWhole
    ? `\\documentclass[tikz, border=4pt]{standalone}\n${packages}\n\\usetikzlibrary{${libraries}}\n\n\\begin{document}\n${body}\n\\end{document}\n`
    : `% This needs, before \\begin{document}:\n%   ${packages}\n%   \\usetikzlibrary{${libraries}}\n${body}\n`
}
