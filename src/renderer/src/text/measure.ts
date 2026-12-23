import type { SceneElement } from '../scene/model'
import { fontStack } from './fonts'

export const lineSpacing = 1.2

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

export const textBaseline = (font: Font): number => measurer.baseline(font)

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
