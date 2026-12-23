import { completePatches } from '../arrows/solve'
import type { Bounds, Point } from '../scene/geometry'
import type { ElementId, Operation, Scene, SceneElement } from '../scene/model'
import { movablesIn } from '../scene/tree'
import { movePatches, type Patches } from './transform'

/** Sections can touch. Less than this is a rounding error. */
const tolerance = 0.001

const overlap = (a: Bounds, b: Bounds) =>
  a.x < b.x + b.width - tolerance && b.x < a.x + a.width - tolerance && a.y < b.y + b.height - tolerance && b.y < a.y + a.height - tolerance

const sectionsOf = (scene: Scene) => scene.order.map((id) => scene.elements[id]!).filter((e) => e.kind === 'section')
const isSameBox = (a: Bounds, b: Bounds) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

/** The move closest to the wanted one that keeps the boxes, which move together, off the others. */
export function freeMove(boxes: readonly Bounds[], others: readonly Bounds[], wanted: Point): Point {
  // Each pair of boxes rules out the moves within a rectangle.
  const all = boxes.flatMap((box) =>
    others.map((other) => ({
      left: other.x - box.x - box.width,
      right: other.x + other.width - box.x,
      top: other.y - box.y - box.height,
      bottom: other.y + other.height - box.y
    }))
  )
  type Area = (typeof all)[number]
  const isInside = ({ x, y }: Point) => (a: Area) =>
    x > a.left + tolerance && x < a.right - tolerance && y > a.top + tolerance && y < a.bottom - tolerance
  const blocking = new Set(all.filter(isInside(wanted)))
  if (blocking.size === 0) return wanted
  // Only what's joined to the rectangles around the wanted move can matter.
  for (const area of blocking) {
    for (const next of all) {
      if (next.left <= area.right && next.right >= area.left && next.top <= area.bottom && next.bottom >= area.top) blocking.add(next)
    }
  }
  const areas = [...blocking]
  // The closest free move is straight across to an edge, or in a corner where two edges meet.
  const xs = [wanted.x, ...new Set(areas.flatMap((a) => [a.left, a.right]))]
  const ys = [wanted.y, ...new Set(areas.flatMap((a) => [a.top, a.bottom]))]
  const distance = (p: Point) => Math.hypot(p.x - wanted.x, p.y - wanted.y)
  return xs
    .flatMap((x) => ys.map((y) => ({ x, y })))
    .sort((a, b) => distance(a) - distance(b))
    .find((p) => !areas.some(isInside(p)))!
}

/** How far some elements can move before a section among them bumps into another one. */
export function limitMove(scene: Scene, moving: readonly SceneElement[], delta: Point): Point {
  const own = moving.filter((e) => e.kind === 'section')
  if (own.length === 0) return delta
  const ids = new Set(own.map((e) => e.id))
  return freeMove(own, sectionsOf(scene).filter((e) => !ids.has(e.id)), delta)
}

/** Whether a change makes sections overlap that didn't. Those in older drawings stay until they're moved. */
export function makesOverlap(scene: Scene, patches: Patches): boolean {
  const before = sectionsOf(scene)
  const after = before.map((e) => ({ ...e, ...patches[e.id] }))
  return after.some((a, i) => !isSameBox(a, before[i]!) && after.some((b, j) => i !== j && overlap(a, b) && !overlap(before[i]!, before[j]!)))
}

/** The part of a drag that is free. It goes as far as it can, then slides along what's in the way. */
export function limitDrag(drag: Point, isFree: (drag: Point) => boolean): Point {
  if (isFree(drag) || !isFree({ x: 0, y: 0 })) return drag
  const furthest = (from: Point, to: Point): Point => {
    if (isFree(to)) return to
    const at = (part: number) => ({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part })
    let [free, blocked] = [0, 1]
    for (let i = 0; i < 30; i++) {
      const middle = (free + blocked) / 2
      if (isFree(at(middle))) free = middle
      else blocked = middle
    }
    const { x, y } = at(free)
    const round = { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }
    return isFree(round) ? round : { x, y }
  }
  const straight = furthest({ x: 0, y: 0 }, drag)
  const across = furthest(straight, { x: drag.x, y: straight.y })
  return furthest(across, { x: across.x, y: drag.y })
}

/** Moves sections that a change has put on top of others to the closest free place, with their contents. */
export function settleOperations(before: Scene, after: Scene): Operation[] {
  const all = sectionsOf(after)
  const isChanged = (e: SceneElement) => !before.elements[e.id] || !isSameBox(before.elements[e.id]!, e)
  const changed = all.filter(isChanged)
  if (changed.length === 0) return []
  const wasOverlapping = (a: ElementId, b: ElementId) => {
    const [first, second] = [before.elements[a], before.elements[b]]
    return !!first && !!second && overlap(first, second)
  }
  const clash = (a: SceneElement, others: readonly SceneElement[]) => others.some((b) => overlap(a, b) && !wasOverlapping(a.id, b.id))

  const settled = all.filter((e) => !isChanged(e))
  const areApart = !changed.some((a, i) => clash(a, changed.slice(i + 1)))
  const patches: Patches[] = []
  // Pages that were added or moved together keep their arrangement if they can.
  for (const unit of areApart ? [changed] : changed.map((e) => [e])) {
    const { x, y } = unit.some((e) => clash(e, settled)) ? freeMove(unit, settled, { x: 0, y: 0 }) : { x: 0, y: 0 }
    settled.push(...unit.map((e) => ({ ...e, x: e.x + x, y: e.y + y })))
    if (x !== 0 || y !== 0) patches.push(movePatches(movablesIn(after, unit.map((e) => e.id)), { x, y }))
  }
  if (patches.length === 0) return []
  const moved = completePatches(after, Object.assign({}, ...patches) as Patches)
  return Object.entries(moved).map(([id, patch]): Operation => ({ type: 'update', id, patch }))
}
