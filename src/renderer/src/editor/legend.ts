import { solveArrow } from '../arrows/solve'
import { linkStyles } from '../arrows/links'
import { symbolArt, symbolName } from '../library/library'
import { createElement } from '../scene/defaults'
import type { Point } from '../scene/geometry'
import type { SceneElement } from '../scene/model'
import { layoutText, textWidth } from '../text/layout'

export const legendName = 'Legend'

const padding = 16
const iconSize = 32
const rowHeight = 42
const gap = 12

interface Entry {
  readonly key: string
  readonly name: string
  /** The element shown beside the name, in a box of the given size. */
  readonly sample: (x: number, y: number) => SceneElement
}

function entryFor(element: SceneElement): Entry | null {
  const { kind, symbol, link, stroke, fill, strokeWidth } = element
  if (kind === 'symbol') {
    const art = symbolArt(symbol)
    if (!art) return null
    const [, , width, height] = art.viewBox
    const scale = iconSize / Math.max(width, height)
    const size = { width: width * scale, height: height * scale }
    return {
      key: `${symbol} ${stroke} ${fill}`,
      name: symbolName(symbol),
      sample: (x, y) => ({
        ...createElement('symbol', { x: x + (iconSize - size.width) / 2, y: y + (iconSize - size.height) / 2, ...size }, symbolName(symbol)),
        symbol,
        stroke,
        fill,
        strokeWidth: Math.min(1.5, strokeWidth)
      })
    }
  }
  if (kind === 'coverage') {
    const name = element.name.replace(/ \d+$/, '')
    return {
      key: `coverage ${name} ${stroke} ${fill}`,
      name,
      sample: (x, y) => {
        // A narrow beam only fills the top half of its box, so it's drawn larger to look the same size.
        const size = element.beamwidth < 180 ? iconSize * 1.6 : iconSize
        const box = { x: x + (iconSize - size) / 2, y, width: size, height: size }
        const { beamwidth, pattern } = element
        return { ...createElement('coverage', box, name), beamwidth, pattern, rings: Math.min(3, element.rings), stroke, fill, strokeWidth: 1.5 }
      }
    }
  }
  if (kind === 'arrow' && link !== 'plain') {
    const { name } = linkStyles[link]
    return {
      key: `link ${link} ${stroke}`,
      name,
      sample: (x, y) => {
        const box = { x: x - 4, y: y + iconSize / 2, width: iconSize + 8, height: 0 }
        const arrow = { ...createElement('arrow', box, name), link, stroke, strokeWidth: 1.5, endHead: 'none' as const }
        return { ...arrow, ...solveArrow(arrow, () => undefined) }
      }
    }
  }
  return null
}

/** A key to the symbols, coverage and links among some elements. Null if there are none. */
export function buildLegend(elements: readonly SceneElement[], { x, y }: Point): SceneElement[] | null {
  const entries = new Map<string, Entry>()
  for (const element of elements) {
    const entry = entryFor(element)
    if (entry && !entries.has(entry.key)) entries.set(entry.key, entry)
  }
  if (entries.size === 0) return null
  const rows = [...entries.values()].sort((a, b) => a.name.localeCompare(b.name))

  const group = createElement('group', { x: 0, y: 0, width: 0, height: 0 }, legendName)
  const label = (text: string, at: Point, size: number, bold: boolean): SceneElement => {
    const box = createElement('text', { ...at, width: 10, height: 10 }, text)
    const styled = { ...box, text, fontSize: size, bold }
    const width = Math.ceil(textWidth(text, styled)) + 2
    return { ...styled, width, height: layoutText({ ...styled, width }).box.height }
  }
  const title = label(legendName, { x: x + padding, y: y + padding }, 20, true)
  const top = title.y + title.height + 8
  const contents = rows.flatMap((entry, i) => {
    const rowTop = top + i * rowHeight
    const name = label(entry.name, { x: x + padding + iconSize + gap, y: 0 }, 16, false)
    return [entry.sample(x + padding, rowTop), { ...name, y: rowTop + (iconSize - name.height) / 2 }]
  })
  const right = Math.max(...[title, ...contents].filter((e) => e.kind === 'text').map((e) => e.x + e.width))
  const bounds = { x, y, width: right - x + padding, height: top + rows.length * rowHeight - y + padding / 2 }
  const background = { ...createElement('rectangle', bounds, 'Background'), fill: '#FFFFFF', strokeWidth: 1, cornerRadius: 6 }
  return [group, ...[background, title, ...contents].map((e) => ({ ...e, parent: group.id }))]
}
