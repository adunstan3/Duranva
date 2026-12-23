import type { Bounds } from '../scene/geometry'
import { labelled } from '../scene/labels'
import type { SceneElement } from '../scene/model'
import type { MapScale } from '../scene/settings'
import { layoutText } from '../text/layout'
import { lineSpacing, textWidth } from '../text/measure'
import { layoutTable } from '../text/table'
import { rangesIn, type FindOptions, type TextRange } from './find'

/** Where one match is. Its number counts through the text, the cells and then the title, as replacing does. */
export interface FindMark {
  readonly index: number
  /** Around the letters, before the element is turned. More than one if the match runs on to another line. */
  readonly boxes: readonly Bounds[]
  /** For a match in the title of a section, which is drawn apart from it. */
  readonly inTitle: TextRange | null
}

interface Block {
  readonly text: string
  readonly lines: readonly string[]
  readonly style: SceneElement
  readonly left: number
  readonly right: number
  readonly top: number
  readonly lineHeight: number
}

function boxesFor({ start, end }: TextRange, { text, lines, style, left, right, top, lineHeight }: Block): Bounds[] {
  let position = 0
  return lines.flatMap((line, i) => {
    // Wrapping leaves out the spaces between lines.
    const from = Math.max(position, text.indexOf(line, position))
    position = from + line.length
    const [first, last] = [Math.max(0, start - from), Math.min(line.length, end - from)]
    if (first >= last) return []
    const spare = right - left - textWidth(line, style)
    const x = left + (style.align === 'left' ? 0 : style.align === 'center' ? spare / 2 : spare)
    const before = textWidth(line.slice(0, first), style)
    return [{ x: x + before, y: top + i * lineHeight, width: textWidth(line.slice(0, last), style) - before, height: lineHeight }]
  })
}

/** Every match in an element, and where it's drawn. */
export function findMarks(element: SceneElement, query: string, options: FindOptions, scale: MapScale | null): FindMark[] {
  const blocks: Block[] = []
  if (element.text) {
    const { box, lines, lineHeight, indent } = layoutText(labelled(element, { scale }))
    blocks.push({ text: element.text, lines, style: element, left: box.x + indent, right: box.x + box.width, top: box.y, lineHeight })
  }
  if (element.kind === 'table') {
    const { cells, padding } = layoutTable(element)
    for (const { text, lines, style, box, textTop } of cells) {
      const [left, right] = [box.x + padding.x, box.x + box.width - padding.x]
      blocks.push({ text, lines, style, left, right, top: textTop, lineHeight: element.fontSize * lineSpacing })
    }
  }
  const marks = blocks.flatMap((block) => rangesIn(block.text, query, options).map((range) => ({ boxes: boxesFor(range, block), inTitle: null })))
  const titles = element.kind === 'section' ? rangesIn(element.name, query, options).map((inTitle) => ({ boxes: [], inTitle })) : []
  return [...marks, ...titles].map((mark, index) => ({ ...mark, index }))
}
