import type { Bounds } from '../scene/geometry'
import { bandHeight, type Marking } from '../scene/settings'
import { textWidth } from './layout'

export const markingFont = { fontFamily: 'Arial', bold: true, italic: false }

/** The two bands that show a classification on an area. Long markings shrink to fit. */
export function markingBands(marking: Marking, area: Bounds): { text: string; fontSize: number; bands: Bounds[] } {
  const height = bandHeight(area)
  const text = marking.text.toUpperCase()
  const wanted = height * 0.68
  const fontSize = Math.min(wanted, (wanted * area.width * 0.96) / textWidth(text, { ...markingFont, fontSize: wanted }))
  const band = { x: area.x, width: area.width, height }
  return { text, fontSize, bands: [{ ...band, y: area.y }, { ...band, y: area.y + area.height - height }] }
}
