import { addAsset } from '../document/assets'
import { solveArrow } from '../arrows/solve'
import { createElement } from '../scene/defaults'
import type { Bounds, ElementKind, Point, SceneElement } from '../scene/model'
import { completePatch } from '../text/layout'
import { boundsOfPath, readPath, type Segment } from './svgPath'

export interface ConvertedSvg {
  readonly elements: SceneElement[]
  /** What couldn't be kept exactly. */
  readonly changes: Set<string>
}

/** More parts than this would make the drawing slow. */
const maximumParts = 3000

const svgNamespace = 'http://www.w3.org/2000/svg'
const allowed = new Set(
  'svg g path rect circle ellipse line polyline polygon text tspan image use defs symbol lineargradient radialgradient stop clippath mask pattern marker a switch title desc'.split(' ')
)
/** These only describe things that other elements use. */
const definitions = new Set('defs symbol clippath mask pattern marker lineargradient radialgradient title desc'.split(' '))

/** Leaves nothing in the drawing that could run or reach outside it. */
function clean(root: Element): void {
  for (const element of [...root.querySelectorAll('*')]) {
    if (!allowed.has(element.localName.toLowerCase()) || element.namespaceURI !== svgNamespace) element.remove()
  }
  for (const element of [root, ...root.querySelectorAll('*')]) {
    for (const { name, value, localName } of [...element.attributes]) {
      const isAddress = localName === 'href' && !/^(?:#|data:image\/)/i.test(value.trim())
      if (/^on/i.test(localName) || isAddress) element.removeAttribute(name)
    }
  }
}

const hrefOf = (element: Element) => element.getAttribute('href') ?? element.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? ''

/** Swaps each `use` for a copy of what it refers to. */
function expandUses(root: SVGSVGElement): void {
  for (let depth = 0; depth < 8; depth++) {
    const uses = [...root.querySelectorAll('use')].filter((use) => !use.closest('defs, symbol'))
    if (uses.length === 0) return
    for (const use of uses) {
      const id = hrefOf(use).slice(1)
      const source = id && root.querySelector(`#${CSS.escape(id)}`)
      const group = document.createElementNS(svgNamespace, 'g')
      for (const { name, value } of [...use.attributes]) {
        if (!['x', 'y', 'width', 'height', 'href', 'xlink:href', 'transform', 'id'].includes(name)) group.setAttribute(name, value)
      }
      const [x, y] = [Number(use.getAttribute('x')) || 0, Number(use.getAttribute('y')) || 0]
      group.setAttribute('transform', `${use.getAttribute('transform') ?? ''} translate(${x} ${y})`)
      if (source && !source.contains(use) && root.querySelectorAll('*').length < maximumParts * 4) {
        if (source.localName === 'symbol') group.append(...[...source.children].map((child) => child.cloneNode(true)))
        else group.append(source.cloneNode(true))
      }
      use.replaceWith(group)
    }
  }
}

interface Paint {
  readonly colour: string
  readonly alpha: number
}

const round = (n: number) => Math.round(n * 1e5) / 1e5

/** Reads the parts of an SVG picture as shapes, lines, text and pictures that fill the given area. */
export async function convertSvg(bytes: Uint8Array, area: Bounds): Promise<ConvertedSvg> {
  const parsed = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'image/svg+xml').documentElement
  if (parsed.localName !== 'svg' || parsed.namespaceURI !== svgNamespace) throw new Error("This picture can't be read as shapes.")
  const styles = [...parsed.querySelectorAll('style')].map((style) => style.textContent ?? '').join('\n')
  clean(parsed)
  const svg = document.importNode(parsed, true) as unknown as SVGSVGElement
  expandUses(svg)
  if (!svg.getAttribute('viewBox')) {
    const size = (name: string) => parseFloat(svg.getAttribute(name) ?? '') || 300
    svg.setAttribute('viewBox', `0 0 ${size('width')} ${size('height')}`)
  }
  for (const [name, value] of Object.entries({ width: area.width, height: area.height, preserveAspectRatio: 'none' })) {
    svg.setAttribute(name, String(value))
  }

  // Drawn out of sight, so that the browser works out styles and positions.
  const host = document.createElement('div')
  host.style.cssText = `all:initial;position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;color:#000`
  const shadow = host.attachShadow({ mode: 'closed' })
  const sheet = new CSSStyleSheet()
  // Nothing may be fetched from elsewhere.
  sheet.replaceSync(styles.replace(/@import[^;]*;?/gi, '').replace(/url\(\s*(?!['"]?#)[^)]*\)/gi, 'none'))
  shadow.adoptedStyleSheets = [sheet]
  shadow.append(svg)
  document.body.append(host)
  try {
    return await readShapes(svg, area)
  } finally {
    host.remove()
  }
}

async function readShapes(svg: SVGSVGElement, area: Bounds): Promise<ConvertedSvg> {
  const elements: SceneElement[] = []
  const changes = new Set<string>()
  const counts = new Map<string, number>()
  const corner = svg.getBoundingClientRect()
  /** Asked of the browser once for each part, which is what takes the time. */
  const styleOf = (element: Element) => getComputedStyle(element)

  const make = (kind: ElementKind, bounds: Bounds, label: string, patch: Partial<SceneElement>): SceneElement => {
    counts.set(label, (counts.get(label) ?? 0) + 1)
    const { x, y, width, height } = bounds
    const box = { x: area.x + x, y: area.y + y, width: Math.max(0.5, width), height: Math.max(0.5, height) }
    return { ...createElement(kind, box, `${label} ${counts.get(label)}`), ...patch }
  }
  const add = (element: SceneElement) => {
    if (elements.length >= maximumParts) throw new Error('This picture has too many parts to turn into shapes.')
    elements.push(element)
  }

  const paint = (value: string): Paint | null => {
    const link = /url\(["']?#([^"')]+)/.exec(value)
    if (link) {
      let gradient = svg.querySelector(`#${CSS.escape(link[1]!)}`)
      for (let i = 0; i < 5 && gradient && !gradient.querySelector('stop'); i++) {
        const next = hrefOf(gradient).slice(1)
        gradient = next ? svg.querySelector(`#${CSS.escape(next)}`) : null
      }
      const stops = [...(gradient?.querySelectorAll('stop') ?? [])]
      changes.add(stops.length > 0 ? 'gradients became plain colours' : 'patterns were left out')
      const middle = stops[Math.floor(stops.length / 2)]
      if (!middle) return null
      const style = styleOf(middle)
      const stop = paint(style.stopColor)
      return stop && { ...stop, alpha: stop.alpha * Number(style.stopOpacity) }
    }
    const [r, g, b, alpha = 1] = (/^rgba?\(([^)]+)\)/.exec(value)?.[1] ?? '').split(/[\s,/]+/).filter(Boolean).map(Number)
    if (r === undefined || g === undefined || b === undefined || alpha === 0) return null
    const hex = [r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')
    return { colour: `#${hex.toUpperCase()}`, alpha }
  }

  /** The look of a shape. Null if none of it can be seen. */
  const looks = (style: CSSStyleDeclaration, inherited: number, zoom: number): Partial<SceneElement> | null => {
    const fill = paint(style.fill)
    const stroke = paint(style.stroke)
    const strokeWidth = stroke ? parseFloat(style.strokeWidth) * zoom : 0
    if (!fill && strokeWidth === 0) return null
    const visible = fill ? fill.alpha * Number(style.fillOpacity) : stroke!.alpha * Number(style.strokeOpacity)
    return {
      fill: fill?.colour ?? 'transparent',
      ...(stroke && { stroke: stroke.colour }),
      strokeWidth: Math.round(strokeWidth * 100) / 100,
      strokeStyle: style.strokeDasharray === 'none' ? 'solid' : 'dashed',
      opacity: Math.round(Math.min(1, visible * inherited) * 1000) / 1000
    }
  }

  const visit = async (element: Element, inherited: number): Promise<void> => {
    const name = element.localName.toLowerCase()
    if (definitions.has(name)) return
    const style = styleOf(element)
    if (style.display === 'none') return
    const opacity = inherited * Number(style.opacity)
    if (opacity === 0) return
    if (style.clipPath !== 'none' || style.maskImage !== 'none') changes.add('hidden edges of clipped parts now show')
    if (style.filter !== 'none') changes.add('shadows and other effects were left out')

    if (name === 'svg' || name === 'g' || name === 'a' || name === 'switch') {
      for (const child of [...element.children]) await visit(child, opacity)
      return
    }
    if (style.visibility !== 'visible') return
    const matrix = (element as SVGGraphicsElement).getCTM?.()
    if (!matrix) return
    // Nested drawings measure from their own corner, so this goes by where things are on screen.
    const screen = (element as SVGGraphicsElement).getScreenCTM()!
    const { a, b, c, d } = screen
    const [e, f] = [screen.e - corner.left, screen.f - corner.top]
    const zoom = Math.sqrt(Math.abs(a * d - b * c))
    if (zoom === 0) return
    const move = ({ x, y }: Point): Point => ({ x: a * x + c * y + e, y: b * x + d * y + f })

    if (name === 'text') return addText(element, opacity, zoom, (Math.atan2(b, a) * 180) / Math.PI)
    const number = (key: string) => (element as unknown as Record<string, SVGAnimatedLength>)[key]!.baseVal.value
    const isUpright = Math.abs(b) < 1e-6 && Math.abs(c) < 1e-6

    if (name === 'image') {
      const data = hrefOf(element)
      if (!data.startsWith('data:')) return void changes.add('linked pictures were left out')
      const asset = await addAsset(new Uint8Array(await (await fetchData(data)).arrayBuffer()))
      if (!asset || !isUpright || a < 0 || d < 0) return void changes.add('some pictures were left out')
      const start = move({ x: number('x'), y: number('y') })
      add(make('image', { ...start, width: number('width') * a, height: number('height') * d }, 'Picture', { asset, opacity }))
      return
    }

    const look = looks(style, opacity, zoom)
    if (!look) return
    if (isUpright && (name === 'rect' || name === 'ellipse' || name === 'circle')) {
      const isRect = name === 'rect'
      const [rx, ry] = isRect ? [0, 0] : name === 'circle' ? [number('r'), number('r')] : [number('rx'), number('ry')]
      const [x, y] = isRect ? [number('x'), number('y')] : [number('cx') - rx, number('cy') - ry]
      const [width, height] = isRect ? [number('width'), number('height')] : [rx * 2, ry * 2]
      if (width === 0 || height === 0) return
      const [p, q] = [move({ x, y }), move({ x: x + width, y: y + height })]
      const bounds = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), width: Math.abs(q.x - p.x), height: Math.abs(q.y - p.y) }
      const cornerRadius = isRect ? Math.round(Math.max(parseFloat(style.rx) || 0, parseFloat(style.ry) || 0) * zoom * 10) / 10 : 0
      add(make(isRect ? 'rectangle' : 'ellipse', bounds, isRect ? 'Rectangle' : 'Ellipse', { ...look, cornerRadius }))
      return
    }

    const path = readPath(outlineOf(element, name, number)).map(({ type, points }) => ({ type, points: points.map(move) }) as unknown as Segment)
    const corners = path.flatMap((s) => (s.type === 'C' || s.type === 'Z' ? [] : [s.points[0]]))
    if (path.length < 2) return
    if (path.length === 2 && path[1]!.type === 'L') {
      if (!look.strokeWidth) return
      const points = corners.map((p) => ({ x: p.x + area.x, y: p.y + area.y }))
      const heads = { startHead: style.markerStart === 'none' ? 'none' : 'triangle', endHead: style.markerEnd === 'none' ? 'none' : 'triangle' } as const
      const arrow = make('arrow', { x: 0, y: 0, width: 0, height: 0 }, 'Line', { ...look, fill: 'transparent', points, ...heads })
      add({ ...arrow, ...solveArrow(arrow, () => undefined) })
      return
    }
    const bounds = boundsOfPath(path)
    // Nothing can be filled in when a shape is only a line, but its box still needs a size.
    const [width, height] = [Math.max(0.5, bounds.width), Math.max(0.5, bounds.height)]
    const outline = path
      .map(({ type, points }) => type + points.map((p) => `${round((p.x - bounds.x) / width)} ${round((p.y - bounds.y) / height)}`).join(' '))
      .join('')
    add(make('freeform', { ...bounds, width, height }, 'Shape', { ...look, outline }))
  }

  const addText = (text: Element, inherited: number, zoom: number, angle: number): void => {
    if (Math.abs(angle) > 0.5) changes.add('turned text is level now')
    const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const words = (node.textContent ?? '').replace(/\s+/g, ' ').trim()
      const parent = node.parentElement!
      if (!words) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const rect = range.getBoundingClientRect()
      const style = styleOf(parent)
      const look = looks(style, inherited, zoom)
      if (!look || rect.width === 0) continue
      const fontSize = Math.round(parseFloat(style.fontSize) * zoom * 10) / 10
      const slack = fontSize * 0.5
      const align = style.textAnchor === 'middle' ? 'center' : style.textAnchor === 'end' ? 'right' : 'left'
      const before = align === 'left' ? 0 : align === 'right' ? slack : slack / 2
      const box = {
        x: rect.left - corner.left - before,
        y: rect.top - corner.top + rect.height / 2 - fontSize * 0.6,
        width: rect.width + slack,
        height: fontSize * 1.2
      }
      const label = make('text', box, 'Text', {
        text: words,
        fontSize,
        align,
        fontFamily: style.fontFamily.split(',')[0]!.replace(/["']/g, '').trim(),
        bold: Number(style.fontWeight) >= 600,
        italic: style.fontStyle !== 'normal',
        underline: style.textDecorationLine.includes('underline'),
        strikethrough: style.textDecorationLine.includes('line-through'),
        textColor: look.fill === 'transparent' ? look.stroke! : look.fill!,
        opacity: look.opacity!
      })
      add({ ...label, ...completePatch(label, {}) })
    }
  }

  await visit(svg, 1)
  return { elements, changes }
}

/** Reads a data address without the network. */
async function fetchData(address: string): Promise<Blob> {
  const [, isBase64, data] = /^data:[^,]*?(;base64)?,(.*)$/s.exec(address) ?? []
  if (!isBase64) return new Blob([decodeURIComponent(data ?? '')])
  return new Blob([Uint8Array.from(atob(data!.replace(/\s/g, '')), (letter) => letter.charCodeAt(0))])
}

/** The outline of any basic shape as an SVG path. */
function outlineOf(element: Element, name: string, number: (key: string) => number): string {
  switch (name) {
    case 'path':
      return element.getAttribute('d') ?? ''
    case 'line':
      return `M${number('x1')} ${number('y1')}L${number('x2')} ${number('y2')}`
    case 'polyline':
    case 'polygon': {
      const points = element.getAttribute('points')?.trim()
      return points ? `M${points}${name === 'polygon' ? 'Z' : ''}` : ''
    }
    case 'rect': {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(number)
      return `M${x} ${y}h${w}v${h}h${-w!}Z`
    }
    case 'circle':
    case 'ellipse': {
      const [rx, ry] = name === 'circle' ? [number('r'), number('r')] : [number('rx'), number('ry')]
      return `M${number('cx') - rx} ${number('cy')}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`
    }
    default:
      return ''
  }
}
