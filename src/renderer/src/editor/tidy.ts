import { anchorsOf } from '../arrows/attach'
import type { Patches } from '../arrows/solve'
import { boundsOf, centreOf, rotatePoint, unionBounds, type Bounds, type Point } from '../scene/geometry'
import type { Attachment, ElementId, ElementPatch, Scene, SceneElement } from '../scene/model'
import { ancestorsOf, childrenOf, drawablesIn, isHidden, isLocked, movablesIn } from '../scene/tree'
import { movePatches } from './transform'

/** Space between shapes along the arrows, and beside each other. */
const alongGap = 100
const acrossGap = 50

export interface Box {
  readonly id: string
  readonly width: number
  readonly height: number
}

export interface Edge {
  readonly from: string
  readonly to: string
}

interface Node {
  readonly id: string
  /** Size across the layers. */
  readonly size: number
  readonly before: Node[]
  readonly after: Node[]
  at: number
}

/** Turns around the arrows that would make a loop, so that the rest all point the same way. */
export function withoutLoops(ids: readonly string[], edges: readonly Edge[]): { edges: Edge[]; turned: Set<Edge> } {
  const turned = new Set<Edge>()
  const state = new Map<string, 'open' | 'done'>()
  const visit = (start: string) => {
    const stack = [{ id: start, next: edges.filter((e) => e.from === start) }]
    state.set(start, 'open')
    while (stack.length > 0) {
      const top = stack.at(-1)!
      const edge = top.next.shift()
      if (!edge) {
        state.set(top.id, 'done')
        stack.pop()
      } else if (state.get(edge.to) === 'open') turned.add(edge)
      else if (!state.has(edge.to)) {
        state.set(edge.to, 'open')
        stack.push({ id: edge.to, next: edges.filter((e) => e.from === edge.to) })
      }
    }
  }
  // Starting where nothing arrives keeps the natural beginning at the front.
  const starts = ids.filter((id) => !edges.some((e) => e.to === id))
  for (const id of [...starts, ...ids]) if (!state.has(id)) visit(id)
  return { edges: edges.map((e) => (turned.has(e) ? { from: e.to, to: e.from } : e)), turned }
}

/** Puts each shape one step after the last one that leads to it. */
function layersOf(ids: readonly string[], edges: readonly Edge[]): Map<string, number> {
  const layer = new Map(ids.map((id) => [id, 0]))
  const waiting = new Map(ids.map((id) => [id, edges.filter((e) => e.to === id).length]))
  const ready = ids.filter((id) => waiting.get(id) === 0)
  for (const id of ready) {
    for (const { to } of edges.filter((e) => e.from === id)) {
      layer.set(to, Math.max(layer.get(to)!, layer.get(id)! + 1))
      waiting.set(to, waiting.get(to)! - 1)
      if (waiting.get(to) === 0) ready.push(to)
    }
  }
  // Something that only leads on moves up against what follows it.
  for (const id of ids) {
    if (edges.some((e) => e.to === id)) continue
    const next = edges.filter((e) => e.from === id).map((e) => layer.get(e.to)!)
    if (next.length > 0) layer.set(id, Math.min(...next) - 1)
  }
  return layer
}

/** Moves neighbours apart until none overlap, as close as possible to where they want to be. */
function spread(layer: readonly Node[], wanted: readonly number[]): void {
  interface Block { nodes: Node[]; offsets: number[]; sum: number; at: number; length: number }
  const blocks: Block[] = []
  layer.forEach((node, i) => {
    let block: Block = { nodes: [node], offsets: [node.size / 2], sum: wanted[i]! - node.size / 2, at: wanted[i]! - node.size / 2, length: node.size }
    for (let last = blocks.at(-1); last && last.at + last.length + acrossGap > block.at; last = blocks.at(-1)) {
      blocks.pop()
      const shift = last.length + acrossGap
      const nodes = [...last.nodes, ...block.nodes]
      const sum = last.sum + block.sum - shift * block.nodes.length
      block = { nodes, offsets: [...last.offsets, ...block.offsets.map((o) => o + shift)], sum, at: sum / nodes.length, length: shift + block.length }
    }
    blocks.push(block)
  })
  for (const { nodes, offsets, at } of blocks) nodes.forEach((node, i) => (node.at = at + offsets[i]!))
}

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length

interface Layout {
  readonly middles: Map<string, Point>
  /** Where arrows that skip layers go to stay clear of the shapes there. */
  readonly lanes: Map<Edge, Point[]>
}

/** Finds the middle of every shape in a tidy drawing whose arrows all point right, or down. */
export function layeredLayout(boxes: readonly Box[], edges: readonly Edge[], isAcross: boolean): Layout {
  const ids = boxes.map((box) => box.id)
  const layerOf = layersOf(ids, edges)
  const layers: Node[][] = Array.from({ length: Math.max(...layerOf.values()) + 1 }, () => [])
  const nodes = new Map<string, Node>()
  const add = (id: string, size: number, layer: number) => {
    const node: Node = { id, size, before: [], after: [], at: 0 }
    layers[layer]!.push(node)
    return node
  }
  for (const { id, width, height } of boxes) nodes.set(id, add(id, isAcross ? height : width, layerOf.get(id)!))
  const detours = new Map<Edge, { layer: number; node: Node }[]>()
  for (const edge of edges) {
    const { from, to } = edge
    detours.set(edge, [])
    let last = nodes.get(from)!
    // An arrow that skips layers keeps a lane free in each of them.
    for (let layer = layerOf.get(from)! + 1; layer <= layerOf.get(to)!; layer++) {
      const next = layer === layerOf.get(to)! ? nodes.get(to)! : add('', 0, layer)
      if (!next.id) detours.get(edge)!.push({ layer, node: next })
      last.after.push(next)
      next.before.push(last)
      last = next
    }
  }

  for (const layer of layers) spread(layer, layer.map((_, i) => i))
  const settle = (order: readonly Node[][], sides: (node: Node) => readonly Node[], canReorder: boolean) => {
    for (const layer of order) {
      const wanted = new Map(layer.map((node) => [node, sides(node).length > 0 ? mean(sides(node).map((n) => n.at)) : node.at]))
      if (canReorder) layer.sort((a, b) => wanted.get(a)! - wanted.get(b)!)
      spread(layer, layer.map((node) => wanted.get(node)!))
    }
  }
  for (let round = 0; round < 24; round++) {
    const canReorder = round < 16
    settle(layers, (node) => node.before, canReorder)
    settle(layers.toReversed(), (node) => node.after, canReorder)
  }
  settle(layers, (node) => [...node.before, ...node.after], false)

  const depth = layers.map((_, i) => Math.max(...boxes.filter((b) => layerOf.get(b.id) === i).map((b) => (isAcross ? b.width : b.height))))
  const middle = depth.map((size, i) => depth.slice(0, i).reduce((sum, d) => sum + d + alongGap, 0) + size / 2)
  const point = (along: number, across: number) => (isAcross ? { x: along, y: across } : { x: across, y: along })
  return {
    middles: new Map(ids.map((id) => [id, point(middle[layerOf.get(id)!]!, nodes.get(id)!.at)])),
    lanes: new Map(
      [...detours].map(([edge, stops]) => {
        if (stops.length === 0) return [edge, []]
        const gapAfter = (layer: number) => middle[layer]! + (depth[layer]! + alongGap) / 2
        const first = stops[0]!
        const ends = [nodes.get(edge.from)!.at, nodes.get(edge.to)!.at] as const
        // Square-cornered arrows go straight through each of their points, so these are halfway
        // along the straight parts rather than at the corners.
        const lane = [point(gapAfter(first.layer - 1), first.node.at + (ends[0] - first.node.at) / 4)]
        stops.forEach(({ layer, node }, i) => {
          const next = stops[i + 1]?.node.at
          const step = next === undefined ? (ends[1] - node.at) / 4 : (next - node.at) / 2
          lane.push(point(middle[layer]!, node.at))
          if (Math.abs(step) > 1) lane.push(point(gapAfter(layer), node.at + step))
        })
        return [edge, Math.abs(ends[0] - first.node.at) > 4 ? lane : lane.slice(1)]
      })
    )
  }
}

/** Lines things up in rows, roughly in the order they're in now. */
export function gridLayout(boxes: readonly (Box & Point)[]): Map<string, Point> {
  const [width, height] = [Math.max(...boxes.map((b) => b.width)) + acrossGap, Math.max(...boxes.map((b) => b.height)) + acrossGap]
  const all = unionBounds(boxes)!
  const columns = Math.min(boxes.length, Math.max(1, Math.round(Math.sqrt((boxes.length * height * all.width) / (width * Math.max(1, all.height))))))
  const byRow = boxes.toSorted((a, b) => a.y + a.height / 2 - (b.y + b.height / 2))
  const rows = Array.from({ length: Math.ceil(boxes.length / columns) }, (_, i) => byRow.slice(i * columns, (i + 1) * columns))
  return new Map(
    rows.flatMap((row, r) =>
      row.toSorted((a, b) => a.x + a.width / 2 - (b.x + b.width / 2)).map((box, c): [string, Point] => [box.id, { x: c * width, y: r * height }])
    )
  )
}

/** The point on a shape's edge that faces a direction, wherever it's turned to. */
function facing(element: SceneElement, direction: Point): Attachment {
  const { x: cx, y: cy } = centreOf(element)
  const reach = (p: Point) => ((p.x - cx) * direction.x) / element.width + ((p.y - cy) * direction.y) / element.height
  const best = anchorsOf(element).reduce((a, b) => (reach(b) > reach(a) + 1e-6 ? b : a))
  const { x, y } = rotatePoint(best, { x: cx, y: cy }, -element.rotation)
  return { id: element.id, x: (x - element.x) / element.width, y: (y - element.y) / element.height }
}

/** Separate drawings within the same set, each with the shapes that are joined together. */
function clusters(ids: readonly ElementId[], edges: readonly Edge[]): ElementId[][] {
  const groups = new Map(ids.map((id) => [id, [id]]))
  for (const { from, to } of edges) {
    const [a, b] = [groups.get(from)!, groups.get(to)!]
    if (a === b) continue
    a.push(...b)
    for (const id of b) groups.set(id, a)
  }
  return [...new Set(groups.values())]
}

/**
 * Tidies the selection, or everything that's joined by arrows if nothing is selected. Returns no
 * patches if there's nothing to tidy.
 */
export function tidyPatches(scene: Scene, selection: readonly ElementId[]): Patches {
  const isFree = (id: ElementId) => !isLocked(scene, id) && !isHidden(scene, id)
  const picked = selection.filter((id) => scene.elements[id]!.kind !== 'section')
  const parents = [null, ...scene.order.filter((id) => scene.elements[id]!.kind === 'section')]
  // A selected page means its contents.
  const pages = selection.filter((id) => scene.elements[id]!.kind === 'section')
  const patches: Record<ElementId, ElementPatch> = {}

  for (const parent of parents) {
    if (selection.length > 0 && picked.length === 0 && !pages.includes(parent ?? '')) continue
    const units = childrenOf(scene, parent).filter((id) => {
      const { kind } = scene.elements[id]!
      return kind !== 'arrow' && kind !== 'section' && isFree(id) && (picked.length === 0 || picked.includes(id))
    })
    const unitOf = (attachment: Attachment | null) =>
      attachment ? [attachment.id, ...ancestorsOf(scene, attachment.id)].find((id) => units.includes(id)) : undefined
    const arrows = scene.order.flatMap((id) => {
      const arrow = scene.elements[id]!
      if (arrow.kind !== 'arrow' || !isFree(id)) return []
      const [from, to] = [unitOf(arrow.startAttachment), unitOf(arrow.endAttachment)]
      if (!from || !to || from === to) return []
      // An arrow with only a head at its start points the other way.
      const isBackwards = arrow.startHead !== 'none' && arrow.endHead === 'none'
      return [{ arrow, isBackwards, edge: isBackwards ? { from: to, to: from } : { from, to } }]
    })
    const joined = units.filter((id) => arrows.some(({ edge }) => edge.from === id || edge.to === id))
    const boxes = new Map(units.map((id) => [id, unionBounds(drawablesIn(scene, [id]).map(boundsOf))!]))
    const place = (positions: ReadonlyMap<ElementId, Point>, corner: Point) => {
      const placed = [...positions].map(([id, { x, y }]): Bounds => ({ ...boxes.get(id)!, x: x - boxes.get(id)!.width / 2, y: y - boxes.get(id)!.height / 2 }))
      const area = unionBounds(placed)!
      for (const [id, { x, y }] of positions) {
        const from = centreOf(boxes.get(id)!)
        const move = { x: Math.round(corner.x + x - area.x - from.x), y: Math.round(corner.y + y - area.y - from.y) }
        Object.assign(patches, movePatches(movablesIn(scene, [id]), move))
      }
      return { area, shift: { x: corner.x - area.x, y: corner.y - area.y } }
    }

    if (joined.length === 0) {
      if (picked.length > 1 && units.length > 1) {
        const here = units.map((id) => ({ id, ...boxes.get(id)! }))
        place(gridLayout(here), unionBounds(here)!)
      }
      continue
    }

    // Keep the direction that the drawing mostly has already.
    const reach = arrows.map(({ edge }) => {
      const [a, b] = [centreOf(boxes.get(edge.from)!), centreOf(boxes.get(edge.to)!)]
      return Math.abs(b.x - a.x) - Math.abs(b.y - a.y)
    })
    const isAcross = reach.reduce((a, b) => a + b, 0) >= 0
    const start = unionBounds(joined.map((id) => boxes.get(id)!))!
    let corner: Point = start
    const { edges, turned } = withoutLoops(joined, arrows.map(({ edge }) => edge))
    const lanes = new Map<Edge, Point[]>()
    for (const cluster of clusters(joined, edges)) {
      const inside = edges.filter((e) => cluster.includes(e.from))
      const sizes = cluster.map((id) => ({ id, ...boxes.get(id)! }))
      // Shapes start in the order they're in now, which decides ties.
      sizes.sort((a, b) => (isAcross ? a.y - b.y : a.x - b.x))
      const layout = layeredLayout(sizes, inside, isAcross)
      const { area, shift } = place(layout.middles, corner)
      for (const [edge, lane] of layout.lanes) {
        lanes.set(edge, lane.map(({ x, y }) => ({ x: Math.round(x + shift.x), y: Math.round(y + shift.y) })))
      }
      corner = isAcross ? { x: start.x, y: corner.y + area.height + alongGap } : { x: corner.x + area.width + alongGap, y: start.y }
    }

    const [forward, backward, aside] = isAcross
      ? [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }]
      : [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }]
    for (const [i, { arrow, edge, isBackwards }] of arrows.entries()) {
      const [first, last] = [scene.elements[arrow.startAttachment!.id]!, scene.elements[arrow.endAttachment!.id]!]
      const isLoop = turned.has(edge)
      const lane = lanes.get(edges[i]!) ?? []
      const isReversed = isLoop !== isBackwards
      // Between neighbours, an arrow back would lie on top of the one forward.
      const [out, back] = isLoop && lane.length === 0 ? [aside, aside] : isReversed ? [backward, forward] : [forward, backward]
      patches[arrow.id] = {
        points: [arrow.points[0]!, ...(isReversed ? lane.toReversed() : lane), arrow.points.at(-1)!],
        squareFrom: null,
        route: arrow.route === 'curved' ? 'curved' : 'elbow',
        startAttachment: facing(first, out),
        endAttachment: facing(last, back)
      }
    }
  }
  return patches
}
