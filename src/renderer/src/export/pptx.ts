import { drawArrow } from '../arrows/drawing'
import { getAsset } from '../document/assets'
import { boundsOfPoints, centreOf, rotatePoint, type Bounds, type Point } from '../scene/geometry'
import { formatDistance, labelled } from '../scene/labels'
import type { ArrowHead, SceneElement } from '../scene/model'
import { cornersOf, scaledOutline, simplestKind } from '../scene/outline'
import { readableOn, type MapScale } from '../scene/settings'
import { layoutTable } from '../text/table'
import { layoutText } from '../text/layout'
import { markingBands, markingFont } from '../text/marking'
import { escapeXml, packPresentation, type Slide } from './pptxPackage'
import type { ExportTarget } from './targets'

const unitsPerPixel = 9525
/** PowerPoint's limits for a slide's sides. */
const [smallestSide, largestSide] = [96, 5376]

/** Turns something PowerPoint can't draw into a picture. Given by the caller, because it needs a browser. */
export interface Rasteriser {
  /** A symbol without its caption, upright. */
  symbol(element: SceneElement): Promise<{ png: Uint8Array; svg: Uint8Array }>
  picture(asset: string): Promise<Uint8Array>
}

const anchors = { top: 't', middle: 'ctr', bottom: 'b' } as const

type TextStyle = Pick<SceneElement, 'fontFamily' | 'fontSize' | 'bold' | 'italic' | 'underline' | 'textColor' | 'opacity' | 'align'> &
  Partial<Pick<SceneElement, 'strikethrough' | 'list'>>

const colour = (value: string, opacity: number, fraction = 1) => {
  const alpha = Math.round(opacity * fraction * 100_000)
  return `<a:srgbClr val="${value.slice(1).toUpperCase()}">${alpha < 100_000 ? `<a:alpha val="${alpha}"/>` : ''}</a:srgbClr>`
}
const fillOf = (value: string, opacity: number, fraction = 1) =>
  value === 'transparent' ? '<a:noFill/>' : `<a:solidFill>${colour(value, opacity, fraction)}</a:solidFill>`

/** Picture types that every version of PowerPoint shows. Others are redrawn as PNG. */
const readable: Partial<Record<string, string>> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/bmp': 'bmp' }

const headTypes: Record<ArrowHead, string> = { none: 'none', triangle: 'triangle', open: 'arrow', circle: 'oval', bar: 'none' }

/** A path of M, L, Q, C and Z commands, in pixels. */
interface Outline {
  readonly d: string
  readonly isFilled: boolean
}

/** Part of an ellipse as curves. Angles are in degrees clockwise from straight up. */
function arc(centre: Point, rx: number, ry: number, from: number, to: number): string {
  const steps = Math.max(1, Math.ceil((to - from) / 60))
  const step = ((to - from) / steps) * (Math.PI / 180)
  const reach = (4 / 3) * Math.tan(step / 4)
  const at = (angle: number) => ({ x: centre.x + Math.sin(angle) * rx, y: centre.y - Math.cos(angle) * ry })
  const slope = (angle: number) => ({ x: Math.cos(angle) * rx * reach, y: Math.sin(angle) * ry * reach })
  let angle = (from * Math.PI) / 180
  let d = `M${at(angle).x} ${at(angle).y}`
  for (let i = 0; i < steps; i++) {
    const [a, b] = [at(angle), at(angle + step)]
    const [leaving, arriving] = [slope(angle), slope(angle + step)]
    d += `C${a.x + leaving.x} ${a.y + leaving.y} ${b.x - arriving.x} ${b.y - arriving.y} ${b.x} ${b.y}`
    angle += step
  }
  return d
}

const pointsIn = (d: string): Point[] =>
  [...d.matchAll(/(-?[\d.]+(?:e-?\d+)?) (-?[\d.]+(?:e-?\d+)?)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }))

/** Splits an equation into its letters, each with its holes, because PowerPoint may cut out the places where two of them overlap. */
function lettersOf(d: string): string[] {
  const letters: string[] = []
  for (const part of d.split(/(?=M)/)) {
    const points = pointsIn(part)
    const area = points.reduce((total, p, i) => {
      const next = points[(i + 1) % points.length]!
      return total + p.x * next.y - next.x * p.y
    }, 0)
    // Letters go one way round, and holes go the other.
    if (area >= 0 || letters.length === 0) letters.push(part)
    else letters.push(letters.pop()! + part)
  }
  return letters
}

/** Writes the shapes of one slide. */
class SlideWriter {
  private readonly parts: string[] = []
  readonly media = new Map<string, { bytes: Uint8Array; extension: string }>()
  private readonly known = new Map<string, string>()
  private nextId = 2

  constructor(
    private readonly origin: Point,
    private readonly factor: number,
    private readonly rasteriser: Rasteriser
  ) {}

  get shapes(): string {
    return this.parts.join('')
  }

  private readonly size = (pixels: number) => Math.round(pixels * this.factor * unitsPerPixel)

  private place({ x, y, width, height }: Bounds, rotation = 0, flips = ''): string {
    const turn = rotation ? ` rot="${Math.round(rotation * 60_000)}"` : ''
    const [left, top] = [this.size(x - this.origin.x), this.size(y - this.origin.y)]
    return `<a:xfrm${turn}${flips}><a:off x="${left}" y="${top}"/><a:ext cx="${this.size(width)}" cy="${this.size(height)}"/></a:xfrm>`
  }

  private line(element: Pick<SceneElement, 'stroke' | 'strokeWidth' | 'strokeStyle' | 'opacity'>, ends = ''): string {
    const { stroke, strokeWidth, strokeStyle, opacity } = element
    if (strokeWidth === 0) return '<a:ln><a:noFill/></a:ln>'
    const dash = strokeStyle === 'solid' ? '' : `<a:prstDash val="${strokeStyle === 'dashed' ? 'dash' : 'sysDot'}"/>`
    const cap = strokeStyle === 'dotted' ? ' cap="rnd"' : ''
    return `<a:ln w="${this.size(strokeWidth)}"${cap}>${fillOf(stroke, opacity)}${dash}<a:round/>${ends}</a:ln>`
  }

  private outline(paths: readonly Outline[], { x, y, width, height }: Bounds): string {
    const written = paths.map(({ d, isFilled }) => {
      const commands = [...d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)].map(([, command, numbers]) => {
        const points = pointsIn(numbers!)
          .map((p) => `<a:pt x="${this.size(p.x - x)}" y="${this.size(p.y - y)}"/>`)
          .join('')
        const name = { M: 'moveTo', L: 'lnTo', Q: 'quadBezTo', C: 'cubicBezTo', Z: 'close' }[command!]
        return points ? `<a:${name}>${points}</a:${name}>` : `<a:${name}/>`
      })
      return `<a:path w="${this.size(width)}" h="${this.size(height)}"${isFilled ? '' : ' fill="none"'}>${commands.join('')}</a:path>`
    })
    return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst>${written.join('')}</a:pathLst></a:custGeom>`
  }

  private text(text: string, style: TextStyle, anchor: 't' | 'ctr' | 'b', insets: readonly number[]): string {
    const [left, top, right, bottom] = insets.map(this.size)
    const paragraphs = this.paragraphs(text, style)
    return `<p:txBody><a:bodyPr wrap="square" lIns="${left}" tIns="${top}" rIns="${right}" bIns="${bottom}" anchor="${anchor}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paragraphs}</p:txBody>`
  }

  private paragraphs(text: string, style: TextStyle): string {
    const points = Math.min(400_000, Math.max(100, Math.round(style.fontSize * this.factor * 75)))
    const font = escapeXml(style.fontFamily)
    const look = `lang="en-US" sz="${points}" b="${style.bold ? 1 : 0}" i="${style.italic ? 1 : 0}"${style.underline ? ' u="sng"' : ''}${style.strikethrough ? ' strike="sngStrike"' : ''} dirty="0"`
    const inner = `${fillOf(style.textColor, style.opacity)}<a:latin typeface="${font}"/><a:cs typeface="${font}"/>`
    const align = { left: 'l', center: 'ctr', right: 'r' }[style.align]
    const marker = { none: '', bullet: '<a:buFont typeface="Arial"/><a:buChar char="•"/>', number: '<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"/>' }[style.list ?? 'none']
    const indent = this.size(style.fontSize * (style.list === 'number' ? 1.3 : 0.9))
    const margins = marker && ` marL="${indent}" indent="-${indent}"`
    const paragraphs = text.split('\n').map((line) => {
      const spacing = `<a:lnSpc><a:spcPts val="${Math.min(158_400, Math.round(points * 1.2))}"/></a:lnSpc>`
      const run = line ? `<a:r><a:rPr ${look}>${inner}</a:rPr><a:t>${escapeXml(line)}</a:t></a:r>` : `<a:endParaRPr ${look}/>`
      return `<a:p><a:pPr${margins} algn="${align}">${spacing}${marker}</a:pPr>${run}</a:p>`
    })
    return paragraphs.join('')
  }

  private name(name: string): string {
    return `<p:cNvPr id="${this.nextId++}" name="${escapeXml(name)}"/>`
  }

  private shape(name: string, properties: string, text = '', isTextBox = false): void {
    const body = text || '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody>'
    this.parts.push(
      `<p:sp><p:nvSpPr>${this.name(name)}<p:cNvSpPr${isTextBox ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr><p:spPr>${properties}</p:spPr>${body}</p:sp>`
    )
  }

  /** Words on their own, such as a caption. */
  label(name: string, text: string, box: Bounds, style: TextStyle, rotation = 0, anchor: 't' | 'ctr' | 'b' = 't'): void {
    // A little extra room, so that small differences in fonts don't add line breaks.
    const slack = style.fontSize * 0.3
    const left = style.align === 'left' ? 0 : style.align === 'right' ? slack : slack / 2
    const roomy = { ...box, x: box.x - left, width: box.width + slack }
    this.shape(name, `${this.place(roomy, rotation)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/>`, this.text(text, style, anchor, [0, 0, 0, 0]), true)
  }

  band(text: string, area: Bounds, background: string, style: TextStyle): void {
    const look = `${this.place(area)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillOf(background, 1)}<a:ln><a:noFill/></a:ln>`
    this.shape('Classification', look, this.text(text, style, 'ctr', [0, 0, 0, 0]))
  }

  private addMedia(key: string, bytes: Uint8Array, extension: string): string {
    const known = this.known.get(key)
    if (known) return known
    const id = `rId${this.media.size + 2}`
    this.media.set(id, { bytes, extension })
    this.known.set(key, id)
    return id
  }

  private picture(name: string, blip: string, geometry: string, crop = ''): void {
    this.parts.push(
      `<p:pic><p:nvPicPr>${this.name(name)}<p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill>${blip}${crop}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${geometry}</p:spPr></p:pic>`
    )
  }

  private async image(element: SceneElement): Promise<void> {
    const { asset, crop, outline, cornerRadius, width, height, rotation, name, opacity } = element
    const stored = asset && getAsset(asset)
    if (!asset || !stored) return
    const extension = readable[stored.type]
    const id = this.known.get(asset) ?? this.addMedia(asset, extension ? stored.bytes : await this.rasteriser.picture(asset), extension ?? 'png')
    const faded = opacity < 1 ? `<a:alphaModFix amt="${Math.round(opacity * 100_000)}"/>` : ''
    const part = (n: number) => Math.round(n * 100_000)
    const cropped = `<a:srcRect l="${part(crop.x)}" t="${part(crop.y)}" r="${part(1 - crop.x - crop.width)}" b="${part(1 - crop.y - crop.height)}"/>`
    const shape = outline
      ? this.outline([{ d: scaledOutline(element), isFilled: true }], element)
      : this.box(cornerRadius, width, height)
    this.picture(name, `<a:blip r:embed="${id}">${faded}</a:blip>`, this.place(element, rotation) + shape + fillOf(element.fill, opacity) + this.line(element), cropped)
  }

  private box(radius: number, width: number, height: number): string {
    if (radius === 0) return '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
    const amount = Math.min(50_000, Math.round((radius / Math.max(1, Math.min(width, height))) * 100_000))
    return `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${amount}"/></a:avLst></a:prstGeom>`
  }

  private async symbol(element: SceneElement): Promise<void> {
    const { symbol, stroke, fill, strokeWidth, width, height, opacity } = element
    const key = [symbol, stroke, fill, strokeWidth, width, height].join()
    let id = this.known.get(key)
    if (!id) {
      const { png, svg } = await this.rasteriser.symbol({ ...element, text: '', rotation: 0, opacity: 1 })
      id = this.addMedia(key, png, 'png')
      this.addMedia(`${key} svg`, svg, 'svg')
    }
    const faded = opacity < 1 ? `<a:alphaModFix amt="${Math.round(opacity * 100_000)}"/>` : ''
    // Newer versions of PowerPoint show the drawing, which stays sharp. Older ones show the picture.
    const drawing = `<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${this.known.get(`${key} svg`)}"/></a:ext></a:extLst>`
    this.picture(element.name, `<a:blip r:embed="${id}">${faded}${drawing}</a:blip>`, `${this.place(element, element.rotation)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`)
  }

  private arrow(element: SceneElement): void {
    const { path, link, name, startHead, endHead } = element
    const [start, end] = [path[0]!, path.at(-1)!]
    const ends = `<a:headEnd type="${headTypes[startHead]}" w="lg" len="lg"/><a:tailEnd type="${headTypes[endHead]}" w="lg" len="lg"/>`
    const hasBar = startHead === 'bar' || endHead === 'bar'
    if (path.length === 2 && link === 'plain' && !hasBar) {
      const flips = `${end.x < start.x ? ' flipH="1"' : ''}${end.y < start.y ? ' flipV="1"' : ''}`
      this.parts.push(
        `<p:cxnSp><p:nvCxnSpPr>${this.name(name)}<p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>${this.place(boundsOfPoints(path), 0, flips)}<a:prstGeom prst="line"><a:avLst/></a:prstGeom>${this.line(element, ends)}</p:spPr></p:cxnSp>`
      )
      return
    }
    // Drawn without heads, so that the line reaches all the way to them.
    const { line } = drawArrow({ ...element, startHead: 'none', endHead: 'none' })
    const bars = drawArrow(element).heads.filter((_, i, all) => (all.length === 2 ? [startHead, endHead][i] : startHead === 'none' ? endHead : startHead) === 'bar')
    const outlines = [line, ...bars.map((bar) => bar.d)].map((d) => ({ d, isFilled: false }))
    const bounds = boundsOfPoints(outlines.flatMap(({ d }) => pointsIn(d)))
    this.shape(name, this.place(bounds) + this.outline(outlines, bounds) + '<a:noFill/>' + this.line(element, ends))
  }

  private table(element: SceneElement): void {
    const { cells, columns, rows, padding } = layoutTable(element)
    const anchor = anchors[element.verticalAlign]
    const [across, down] = [this.size(padding.x), this.size(padding.y)]
    // The space between lines differs a little between programs, so words could need slightly more room.
    const margins = `marL="${across}" marR="${across}" marT="${Math.round(down / 2)}" marB="${Math.round(down / 2)}"`
    const borders = ['L', 'R', 'T', 'B'].map((side) => this.line(element).replace('<a:ln', `<a:ln${side}`).replace('</a:ln>', `</a:ln${side}>`)).join('')
    const written = rows.map((height, i) => {
      const row = cells
        .filter((cell) => cell.row === i)
        .map(({ text, style }) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${this.paragraphs(text, { ...style, list: 'none' })}</a:txBody><a:tcPr ${margins} anchor="${anchor}">${borders}${fillOf(style.fill, style.opacity)}</a:tcPr></a:tc>`)
      return `<a:tr h="${this.size(height)}">${row.join('')}</a:tr>`
    })
    const grid = columns.map((width) => `<a:gridCol w="${this.size(width)}"/>`).join('')
    const place = this.place(element).replaceAll('a:xfrm', 'p:xfrm')
    this.parts.push(
      `<p:graphicFrame><p:nvGraphicFramePr>${this.name(element.name)}<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${place}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr${element.hasHeader ? ' firstRow="1"' : ''}/><a:tblGrid>${grid}</a:tblGrid>${written.join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
    )
  }

  private coverage(element: SceneElement, scale: MapScale | null): void {
    const { width, height, beamwidth, rings, rotation, fill, stroke, opacity, pattern, name, strokeWidth, showDistance } = element
    const centre = centreOf(element)
    const isRound = beamwidth === 360
    const ring = (part: number) => arc(centre, (width / 2) * part, (height / 2) * part, -beamwidth / 2, beamwidth / 2)
    const edge = ring(1) + (isRound ? 'Z' : `L${centre.x} ${centre.y}Z`)
    const inner = Array.from({ length: rings - 1 }, (_, i) => ({ d: ring((i + 1) / rings), isFilled: false }))
    const paint =
      pattern === 'hatched'
        ? `<a:pattFill prst="wdUpDiag"><a:fgClr>${colour(stroke, opacity)}</a:fgClr><a:bgClr>${colour(fill === 'transparent' ? '#FFFFFF' : fill, opacity, fill === 'transparent' ? 0 : 0.35)}</a:bgClr></a:pattFill>`
        : fillOf(fill, opacity, 0.35)
    this.shape(name, this.place(element, rotation) + this.outline([{ d: edge, isFilled: true }, ...inner], element) + paint + this.line(element))
    const dot = Math.max(3, strokeWidth * 1.5)
    const spot = { x: centre.x - dot, y: centre.y - dot, width: dot * 2, height: dot * 2 }
    this.shape(`${name} centre`, `${this.place(spot)}<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>${fillOf(stroke, opacity)}<a:ln><a:noFill/></a:ln>`)
    if (!showDistance || !scale) return
    const fontSize = Math.max(8, element.fontSize * 0.7)
    for (let i = 1; i <= rings; i++) {
      const at = rotatePoint({ x: centre.x, y: centre.y - ((height / 2) * i) / rings }, centre, rotation)
      const box = { x: at.x - 60, y: at.y - fontSize * 0.6, width: 120, height: fontSize * 1.2 }
      this.label(`${name} range`, formatDistance(((width / 2) * i) / rings, scale), box, { ...element, fontSize, textColor: stroke, align: 'center', bold: false, italic: false, underline: false, strikethrough: false, list: 'none' })
    }
  }

  async add(plain: SceneElement, scale: MapScale | null): Promise<void> {
    const element = labelled(plain, { scale })
    const { kind, name, text, rotation, width, height, fill, opacity } = element
    if (kind === 'group') return
    if (kind === 'arrow' || kind === 'symbol' || kind === 'coverage') {
      if (kind === 'arrow') this.arrow(element)
      else if (kind === 'symbol') await this.symbol(element)
      else this.coverage(element, scale)
      if (!text) return
      const { box } = layoutText(element)
      const middle = rotatePoint(centreOf(box), centreOf(element), kind === 'arrow' ? 0 : rotation)
      const turned = { ...box, x: middle.x - box.width / 2, y: middle.y - box.height / 2 }
      return this.label(`${name} label`, text, turned, element, kind === 'symbol' ? rotation : 0)
    }
    if (kind === 'table') return this.table(element)
    if (kind === 'text') {
      if (fill !== 'transparent' || element.strokeWidth > 0) {
        this.shape(`${name} box`, `${this.place(element, rotation)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillOf(fill, opacity)}${this.line(element)}`)
      }
      return this.label(name, text, element, element, rotation, anchors[element.verticalAlign])
    }
    if (kind === 'image') {
      await this.image(element)
      if (text) this.label(`${name} text`, text, layoutText(element).box, element, 0)
      return
    }

    const presets: Partial<Record<SceneElement['kind'], string>> = { ellipse: 'ellipse', triangle: 'triangle', diamond: 'diamond', note: 'foldedCorner' }
    const shape = simplestKind(element)
    const preset = presets[shape]
    const corners = cornersOf(element)
    const geometry = preset
      ? `<a:prstGeom prst="${preset}"><a:avLst/></a:prstGeom>`
      : kind === 'freeform'
        ? this.outline((element.equation ? lettersOf(scaledOutline(element)) : [scaledOutline(element)]).map((d) => ({ d, isFilled: true })), element)
        : shape === 'polygon'
          ? this.outline([{ d: `M${corners.map((p) => `${p.x} ${p.y}`).join('L')}Z`, isFilled: true }], element)
          : this.box(kind === 'rectangle' ? element.cornerRadius : 0, width, height)
    const anchor = anchors[element.verticalAlign]
    const padding = kind === 'note' ? Math.min(12, width / 4, height / 4) : Math.min(8, width / 8)
    const [across, down] = shape === 'polygon' ? [width * 0.146 + padding, height * 0.146] : [padding, kind === 'note' ? padding : 0]
    const words = text && kind !== 'section' ? this.text(text, element, anchor, [across, down, across, down]) : ''
    this.shape(name, this.place(element, rotation) + geometry + fillOf(fill, opacity) + this.line(element), words)
  }
}

/** Makes a PowerPoint file with one slide for each page. Shapes, lines and text can be edited in it. */
export async function renderPptx(targets: readonly ExportTarget[], rasteriser: Rasteriser): Promise<Uint8Array> {
  // Every slide in a presentation has the same size, so other pages are scaled to fit the first.
  const { width, height } = targets[0]!.bounds
  const factor = Math.max(1, smallestSide / Math.min(width, height)) * Math.min(1, largestSide / Math.max(width, height))
  const slides: Slide[] = []
  for (const { bounds, elements, marking, scale } of targets) {
    const fit = Math.min(width / bounds.width, height / bounds.height)
    const origin = {
      x: bounds.x - (width / fit - bounds.width) / 2,
      y: bounds.y - (height / fit - bounds.height) / 2
    }
    const writer = new SlideWriter(origin, factor * fit, rasteriser)
    const [page, ...contents] = elements
    const fills = page?.kind === 'section' && page.x === bounds.x && page.y === bounds.y && page.width === bounds.width && page.height === bounds.height
    const isExact = fills && Math.abs(bounds.width / bounds.height / (width / height) - 1) < 0.001 && page.strokeWidth === 0 && page.opacity === 1
    const background =
      isExact && page.fill !== 'transparent' ? `<p:bg><p:bgPr>${fillOf(page.fill, 1)}<a:effectLst/></p:bgPr></p:bg>` : ''
    for (const element of background ? contents : elements) await writer.add(element, scale)
    if (marking) {
      const { text, fontSize, bands } = markingBands(marking, bounds)
      for (const band of bands) {
        const style = { ...markingFont, fontSize, underline: false, textColor: readableOn(marking.colour), opacity: 1, align: 'center' as const }
        writer.band(text, band, marking.colour, style)
      }
    }
    slides.push({ shapes: writer.shapes, background, media: writer.media })
  }
  const side = (pixels: number) => Math.round(pixels * factor * unitsPerPixel)
  return packPresentation(slides, side(width), side(height))
}
