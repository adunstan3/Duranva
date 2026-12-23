import { middleOf } from '../arrows/drawing'
import { placeRotated, type Bounds } from '../scene/geometry'
import type { ElementPatch, SceneElement } from '../scene/model'
import { fontStack } from './fonts'

const lineSpacing = 1.2
/** Labels on arrows wrap at this width. */
const labelWidth = 200
/** Captions under symbols can be wider than the symbol. */
const captionWidth = 160

export interface TextLayout {
  /** The text block, which can be taller than the shape it belongs to. */
  readonly box: Bounds
  readonly lines: readonly string[]
  readonly lineHeight: number
  /** Distance from the top of a line to its baseline. */
  readonly baseline: number
}

type Font = Pick<SceneElement, 'fontFamily' | 'fontSize' | 'bold' | 'italic'>

interface Measurer {
  width(text: string, font: Font): number
  baseline(font: Font): number
}

let context: CanvasRenderingContext2D | null = null

function setFont(font: Font): CanvasRenderingContext2D {
  context ??= document.createElement('canvas').getContext('2d')!
  // Measured at a fixed size so that wrapping doesn't change as text is scaled.
  context.font = `${font.italic ? 'italic ' : ''}${font.bold ? 700 : 400} 100px ${fontStack(font.fontFamily)}`
  return context
}

const browserMeasurer: Measurer = {
  width: (text, font) => (setFont(font).measureText(text).width * font.fontSize) / 100,
  baseline: (font) => {
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = setFont(font).measureText('x')
    return (font.fontSize * (lineSpacing * 100 + ascent - descent)) / 200
  }
}

/** Every letter is half as wide as it is tall. Used outside a browser, in unit tests. */
const simpleMeasurer: Measurer = {
  width: (text, font) => text.length * font.fontSize * 0.5,
  baseline: (font) => font.fontSize
}

const measurer = typeof document === 'undefined' ? simpleMeasurer : browserMeasurer

export const textWidth = (text: string, font: Font): number => measurer.width(text, font)

export function wrapText(text: string, maxWidth: number, width: (text: string) => number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    // Each piece is a word with the spaces that follow it. Trailing spaces may hang over the edge.
    for (const piece of paragraph.match(/\s*\S+\s*|\s+/g) ?? []) {
      if (width((line + piece).trimEnd()) <= maxWidth) {
        line += piece
        continue
      }
      if (line) lines.push(line.trimEnd())
      line = ''
      // Break a word only when it can't fit on a line of its own.
      for (const letter of piece) {
        if (line && width((line + letter).trimEnd()) > maxWidth) {
          lines.push(line)
          line = ''
        }
        line += letter
      }
    }
    lines.push(line.trimEnd())
  }
  return lines
}

/** The part of a shape that text is wrapped inside. */
function textRegion(element: SceneElement): Bounds {
  const { kind, x, y, width, height, path } = element
  if (kind === 'text') return { x, y, width, height }
  const inset = (left: number, top: number, w: number, h: number): Bounds => {
    const padding = Math.min(8, (width * w) / 4)
    return {
      x: x + width * left + padding,
      y: y + height * top,
      width: Math.max(1, width * w - padding * 2),
      height: height * h
    }
  }
  switch (kind) {
    case 'rectangle':
    case 'freeform':
    case 'image':
      return inset(0, 0, 1, 1)
    case 'note': {
      const padding = Math.min(12, width / 4, height / 4)
      return { x: x + padding, y: y + padding, width: Math.max(1, width - padding * 2), height: height - padding * 2 }
    }
    case 'ellipse':
    case 'polygon':
      return inset(0.146, 0.146, 0.708, 0.708)
    case 'diamond':
      return inset(0.25, 0.25, 0.5, 0.5)
    case 'triangle':
      return inset(0.25, 0.5, 0.5, 0.5)
    case 'arrow': {
      const { x, y } = middleOf(path)
      return { x: x - labelWidth / 2, y, width: labelWidth, height: 0 }
    }
    case 'symbol': {
      const room = Math.max(width, captionWidth)
      return { x: x + (width - room) / 2, y: y + height + 4, width: room, height: 0 }
    }
    case 'coverage': {
      // Halfway along the beam, or just under the antenna when it covers all directions.
      const room = Math.max(1, width * 0.45)
      return { x: x + (width - room) / 2, y: element.beamwidth === 360 ? y + height / 2 + 8 : y + height * 0.25, width: room, height: 0 }
    }
    case 'section':
    case 'group':
      return { x, y, width, height }
  }
}

const cache = new WeakMap<SceneElement, TextLayout>()

export function layoutText(element: SceneElement): TextLayout {
  const cached = cache.get(element)
  if (cached) return cached
  const region = textRegion(element)
  const lines = wrapText(element.text, region.width + 0.01, (text) => measurer.width(text, element))
  const lineHeight = element.fontSize * lineSpacing
  const height = lines.length * lineHeight
  const spare = region.height - height
  const offset = element.verticalAlign === 'top' ? 0 : element.verticalAlign === 'middle' ? spare / 2 : spare
  const layout = {
    box: { ...region, y: element.kind === 'text' ? region.y : region.y + offset, height },
    lines,
    lineHeight,
    baseline: measurer.baseline(element)
  }
  cache.set(element, layout)
  return layout
}

/** Adds the new height to a change that makes a text box re-wrap. */
export function completePatch(element: SceneElement, patch: ElementPatch): ElementPatch {
  if (element.kind !== 'text') return patch
  const before = { ...element, ...patch }
  const { height } = layoutText(before).box
  // The top stays put as the box grows.
  const { x, y } = placeRotated(before, { ...before, height }, before.rotation)
  return { ...patch, x, y, height }
}
