import { middleOf } from '../arrows/drawing'
import { placeRotated, type Bounds } from '../scene/geometry'
import type { ElementPatch, SceneElement } from '../scene/model'
import { simplestKind } from '../scene/outline'
import { lineSpacing, textBaseline, textWidth, wrapText } from './measure'
import { tableHeight } from './table'

export { textWidth, wrapText }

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
  /** The space on the left of the lines of a list. */
  readonly indent: number
  readonly markers: readonly ListMarker[]
}

/** A bullet or number in front of a paragraph. */
export interface ListMarker {
  readonly text: string
  /** The line it's on. */
  readonly line: number
  /** From the left of the text block. */
  readonly x: number
  /** Only shown while typing, because nothing follows it yet. */
  readonly isEmpty: boolean
}

/** The part of a shape that text is wrapped inside. */
function textRegion(element: SceneElement): Bounds {
  const { x, y, width, height, path } = element
  const inset = (left: number, top: number, w: number, h: number): Bounds => {
    const padding = Math.min(8, (width * w) / 4)
    return {
      x: x + width * left + padding,
      y: y + height * top,
      width: Math.max(1, width * w - padding * 2),
      height: height * h
    }
  }
  switch (simplestKind(element)) {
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
    case 'text':
    case 'table':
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
  const paragraphs = element.text.split('\n')
  const hasList = element.list !== 'none'
  const markerOf = (number: number) => (element.list === 'number' ? `${number}.` : '•')
  const gap = element.fontSize * 0.4
  const wanted = hasList ? Math.max(element.fontSize * 0.8, textWidth(markerOf(paragraphs.length), element) + gap) : 0
  const indent = Math.min(wanted, region.width / 2)
  const room = region.width - indent
  const lines: string[] = []
  const markers: ListMarker[] = []
  let number = 1
  for (const paragraph of paragraphs) {
    const wrapped = wrapText(paragraph, room + 0.01, (text) => textWidth(text, element))
    if (hasList) {
      // Beside the words, wherever they're aligned.
      const spare = room - textWidth(wrapped[0]!, element)
      const x = element.align === 'left' ? 0 : element.align === 'center' ? spare / 2 : spare
      const isEmpty = paragraph.trim() === ''
      markers.push({ text: markerOf(number), line: lines.length, x, isEmpty })
      if (!isEmpty) number++
    }
    lines.push(...wrapped)
  }
  const lineHeight = element.fontSize * lineSpacing
  const height = lines.length * lineHeight
  const spare = region.height - height
  const offset = element.verticalAlign === 'top' ? 0 : element.verticalAlign === 'middle' ? spare / 2 : spare
  const layout = {
    box: { ...region, y: region.y + offset, height },
    lines,
    lineHeight,
    baseline: textBaseline(element),
    indent,
    markers
  }
  cache.set(element, layout)
  return layout
}

/** Whether a text box is just as tall as its words. Such a box keeps following them. */
export const isFitted = (element: SceneElement) => element.height <= layoutText(element).box.height + 0.5

/** Adds the new height to a change that makes a text box or table re-wrap. */
export function completePatch(element: SceneElement, patch: ElementPatch): ElementPatch {
  if (element.kind !== 'text' && element.kind !== 'table') return patch
  const before = { ...element, ...patch }
  const needed = element.kind === 'table' ? tableHeight(before) : layoutText(before).box.height
  // Both can be made taller than their words need.
  const follows = element.kind === 'text' && patch.height === undefined && isFitted(element)
  const height = follows ? needed : Math.max(before.height, needed)
  // The top stays put as the box grows.
  const { x, y } = placeRotated(before, { ...before, height }, before.rotation)
  return { ...patch, x, y, height }
}
