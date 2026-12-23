import type { Point } from '../scene/geometry'
import type { ElementStyle, LinkType } from '../scene/model'

/** What picking each kind of link sets. The colours can be changed afterwards. */
export const linkStyles: Record<LinkType, { readonly name: string; readonly style: Partial<ElementStyle> }> = {
  plain: { name: 'Plain line', style: {} },
  radio: { name: 'Radio link', style: { stroke: '#084A79' } },
  radar: { name: 'Radar beam line', style: { stroke: '#2A7F62' } },
  wired: { name: 'Wired link', style: { stroke: '#000000' } },
  jammed: { name: 'Jammed link', style: { stroke: '#C62828' } }
}

interface Sample extends Point {
  /** The direction to one side of the line. */
  readonly nx: number
  readonly ny: number
}

/** Walks along a path, giving the position at any distance from its start. */
function walker(path: readonly Point[]): { total: number; at: (distance: number) => Sample } {
  const segments: { from: Point; ux: number; uy: number; start: number; length: number }[] = []
  let total = 0
  path.slice(1).forEach((to, i) => {
    const from = path[i]!
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    if (length === 0) return
    segments.push({ from, ux: (to.x - from.x) / length, uy: (to.y - from.y) / length, start: total, length })
    total += length
  })
  return {
    total,
    at: (distance) => {
      const segment = segments.find((s) => distance <= s.start + s.length) ?? segments.at(-1)
      if (!segment) return { ...(path[0] ?? { x: 0, y: 0 }), nx: 0, ny: 0 }
      const along = distance - segment.start
      const { from, ux, uy } = segment
      return { x: from.x + ux * along, y: from.y + uy * along, nx: -uy, ny: ux }
    }
  }
}

const turnBetween = (a: Point, b: Point, c: Point) => {
  const turn = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)
  return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
}

/** Swaps sharp corners for curves that start up to `reach` before them, so a pattern can follow the line round. */
function roundCorners(path: readonly Point[], reach: number): Point[] {
  const steps = 10
  return path.flatMap((corner, i) => {
    const [before, after] = [path[i - 1], path[i + 1]]
    if (!before || !after || turnBetween(before, corner, after) < 0.2) return [corner]
    const towards = (end: Point): Point => {
      const length = Math.hypot(end.x - corner.x, end.y - corner.y)
      const share = Math.min(0.5, reach / (length || 1))
      return { x: corner.x + (end.x - corner.x) * share, y: corner.y + (end.y - corner.y) * share }
    }
    const [from, to] = [towards(before), towards(after)]
    return Array.from({ length: steps + 1 }, (_, step) => {
      const t = step / steps
      const mix = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c
      return { x: mix(from.x, corner.x, to.x), y: mix(from.y, corner.y, to.y) }
    })
  })
}

/** Evens out bumps by moving each point a little towards its neighbours, a number of times. */
function smooth(points: readonly Point[], times: number): readonly Point[] {
  if (times === 0) return points
  const next = points.map((p, i) => {
    const [before, after] = [points[i - 1], points[i + 1]]
    return before && after ? { x: (before.x + p.x * 2 + after.x) / 4, y: (before.y + p.y * 2 + after.y) / 4 } : p
  })
  return smooth(next, times - 1)
}

/** Reshapes the line of an arrow to show what kind of link it is. Each result is one stroke. */
export function drawLink(link: LinkType, path: readonly Point[], strokeWidth: number): Point[][] {
  const size = 4 + strokeWidth * 1.5
  const { total, at } = walker(link === 'plain' ? path : roundCorners(path, size * 4))
  if (link === 'plain' || total === 0) return [[...path]]
  const offset = (distance: number, side: number): Point => {
    const { x, y, nx, ny } = at(distance)
    if (side === 0) return { x, y }
    // Leaning gradually from one direction to the next keeps the pattern from jumping or crossing itself.
    const [back, ahead] = [at(distance - size), at(distance + size)]
    const lean = Math.hypot(back.nx + ahead.nx, back.ny + ahead.ny)
    if (lean < 0.01) return { x: x + nx * side, y: y + ny * side }
    return { x: x + ((back.nx + ahead.nx) / lean) * side, y: y + ((back.ny + ahead.ny) / lean) * side }
  }

  if (link === 'wired') {
    const gap = strokeWidth * 1.25
    const steps = Math.max(1, Math.round(total / 4))
    return [-gap, gap].map((side) => Array.from({ length: steps + 1 }, (_, i) => offset((i / steps) * total, side)))
  }

  if (link === 'radio') {
    // Lightning bolts, kept clear of the middle, where the label goes.
    const bolts = total > size * 16 ? [0.25, 0.75] : [0.5]
    const straight = (from: number, to: number) => {
      const steps = Math.max(1, Math.round((to - from) / 4))
      return Array.from({ length: steps + 1 }, (_, i) => offset(from + ((to - from) * i) / steps, 0))
    }
    const reach = Math.min(size * 1.6, total / 4)
    const points: Point[] = []
    let from = 0
    for (const bolt of bolts) {
      const middle = bolt * total
      points.push(...straight(from, middle - reach), offset(middle + reach * 0.35, -size), offset(middle - reach * 0.35, size))
      from = middle + reach
    }
    return [[path[0]!, ...points.slice(1), ...straight(from, total).slice(0, -1), path.at(-1)!]]
  }

  // Waves for radar, and sharp teeth for jamming, with a straight stretch at each end.
  const wavelength = link === 'radar' ? size * 4 : size * 2
  const stepsPerWave = link === 'radar' ? 24 : 4
  const lead = Math.min(size * 1.5, total / 4)
  const waves = Math.max(1, Math.round((total - lead * 2) / wavelength))
  const steps = waves * stepsPerWave
  const wave = Array.from({ length: steps + 1 }, (_, i) => {
    // Waves grow from the straight ends, instead of starting with a corner.
    const swell = link === 'radar' ? Math.min(1, (4 * Math.min(i, steps - i)) / stepsPerWave) : 1
    return offset(lead + ((total - lead * 2) * i) / steps, Math.sin((i / stepsPerWave) * 2 * Math.PI) * size * swell)
  })
  return [[path[0]!, ...(link === 'radar' ? smooth(wave, 8) : wave), path.at(-1)!]]
}
