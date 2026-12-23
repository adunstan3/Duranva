import { createElement } from '../scene/defaults'
import { centreOf, rotatePoint, type Point } from '../scene/geometry'
import type { Attachment, SceneElement } from '../scene/model'
import { isOpenLine } from '../scene/outline'
import { anchorsOf, type Snap } from './attach'
import { solveArrow } from './solve'

/** The sides of a shape in the order that `anchorsOf` lists them, as directions. */
const directions: readonly Point[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 }
]

export interface Connection {
  /** The new shape. Null when connecting to one that's there already. */
  readonly copy: SceneElement | null
  readonly arrow: SceneElement
}

export const canConnect = (element: SceneElement) =>
  !['arrow', 'group', 'section', 'coverage'].includes(element.kind) && !isOpenLine(element)

function attach(element: SceneElement, side: number): Attachment {
  const { x, y } = rotatePoint(anchorsOf(element)[side]!, centreOf(element), -element.rotation)
  return { id: element.id, x: (x - element.x) / element.width, y: (y - element.y) / element.height }
}

/**
 * Joins a side of a shape to a copy of it, or to the shape at `snap`. The copy's middle goes at
 * `centre`, or a comfortable distance away if that's left out.
 */
export function connect(source: SceneElement, side: number, centre: Point | null, snap: Snap | null = null): Connection {
  const from = centreOf(source)
  const along = rotatePoint(directions[side]!, { x: 0, y: 0 }, source.rotation)
  const step = (side % 2 === 0 ? source.height : source.width) + 80
  const to = centre ?? { x: from.x + along.x * step, y: from.y + along.y * step }
  const copy: SceneElement = {
    ...source,
    id: crypto.randomUUID(),
    x: to.x - source.width / 2,
    y: to.y - source.height / 2,
    text: source.kind === 'text' ? source.text : '',
    data: []
  }
  const start = attach(source, side)
  // The copy is joined on whichever side faces back towards the first shape.
  const back = rotatePoint({ x: from.x - to.x, y: from.y - to.y }, { x: 0, y: 0 }, -source.rotation)
  const isSideways = centre ? Math.abs(back.x) * source.height > Math.abs(back.y) * source.width : side % 2 === 1
  const facing = isSideways ? (back.x > 0 ? 1 : 3) : back.y > 0 ? 2 : 0
  const blank = createElement('arrow', { ...from, width: 0, height: 0 })
  const joined: SceneElement = {
    ...blank,
    parent: null,
    route: 'elbow',
    startAttachment: start,
    endAttachment: snap ? snap.attachment : attach(copy, facing)
  }
  const shapes = new Map([source, snap?.target ?? copy].map((e) => [e.id, e]))
  return { copy: snap ? null : copy, arrow: { ...joined, ...solveArrow(joined, (id) => shapes.get(id)) } }
}
