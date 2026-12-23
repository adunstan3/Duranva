import { completePatches, type Patches } from '../arrows/solve'
import type { Point } from '../scene/geometry'
import { applyOperations, type Attachment, type ElementId, type ElementPatch, type Operation, type Scene, type SceneElement } from '../scene/model'
import { ancestorsOf, isContainer, removeOperations, restructure, withDescendants } from '../scene/tree'
import { isFitted } from '../text/layout'

/**
 * Linked copies follow their original. Each part of a copy has the matching part of the original in
 * `linkedTo`. A change to the original reaches a copy unless the copy already differs there, so a
 * copy can have its own label or colour.
 */

/** These belong to each copy, or are worked out separately. */
const ownKeys = new Set<string>([
  'id', 'kind', 'name', 'parent', 'linkedTo', 'locked', 'hidden', 'layerSet', 'format', 'isMaster', 'master',
  'x', 'y', 'width', 'height', 'points', 'path', 'startAttachment', 'endAttachment'
])

const isSame = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

const isClose = (a: number, b: number) => Math.abs(a - b) < 0.01

/** Whether an element is the outermost part of a linked copy. */
export function isCopyRoot(scene: Scene, id: ElementId): boolean {
  const { linkedTo, parent } = scene.elements[id]!
  if (!linkedTo) return false
  const above = parent ? scene.elements[parent]?.linkedTo : null
  return !above || above !== scene.elements[linkedTo]?.parent
}

/** How far an original was moved as a whole, which copies don't follow. */
function wholeMove(before: Scene, after: Scene, ids: readonly ElementId[]): Point {
  let move: Point | null = null
  for (const id of ids) {
    const [a, b] = [before.elements[id], after.elements[id]!]
    if (!a || a.kind === 'group') continue
    const [from, to] = [a.points[0] ?? a, b.points[0] ?? b]
    const isResized = b.kind !== 'arrow' && (a.width !== b.width || a.height !== b.height || a.rotation !== b.rotation)
    const own = { x: to.x - from.x, y: to.y - from.y }
    if (isResized || (move && !(isClose(move.x, own.x) && isClose(move.y, own.y)))) return { x: 0, y: 0 }
    move = own
  }
  return move ?? { x: 0, y: 0 }
}

interface Pair {
  readonly before: SceneElement
  readonly after: SceneElement
  readonly copy: SceneElement
}

/** What a part of a copy takes over from a change to the matching part of its original. */
function follow({ before, after, copy }: Pair, move: Point, attach: (a: Attachment | null) => Attachment | null): ElementPatch {
  const patch: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(after)) {
    const [old, own] = [before[key as keyof SceneElement], copy[key as keyof SceneElement]]
    if (!ownKeys.has(key) && !isSame(old, value) && isSame(old, own)) patch[key] = value
  }
  if (after.kind === 'arrow') {
    const shift = { x: copy.points[0]!.x - before.points[0]!.x, y: copy.points[0]!.y - before.points[0]!.y }
    const isAlike =
      copy.points.length === before.points.length &&
      copy.points.every((p, i) => isClose(p.x - shift.x, before.points[i]!.x) && isClose(p.y - shift.y, before.points[i]!.y))
    const points = after.points.map((p) => ({ x: p.x + shift.x - move.x, y: p.y + shift.y - move.y }))
    if (isAlike && !isSame(points, copy.points)) patch.points = points
    for (const key of ['startAttachment', 'endAttachment'] as const) {
      if (!isSame(before[key], after[key]) && isSame(attach(before[key]), copy[key])) patch[key] = attach(after[key])
    }
    return patch
  }
  // The height of a text box usually follows its words, and then it says nothing about resizing.
  const hasOwnHeight = copy.kind !== 'text' || (isClose(copy.height, before.height) && !(isFitted(copy) && isFitted(after)))
  const isAlike =
    isClose(copy.width, before.width) && (copy.kind === 'text' || isClose(copy.height, before.height)) && copy.rotation === before.rotation
  if (!isAlike) return patch
  const place = {
    x: copy.x + after.x - before.x - move.x,
    y: copy.y + after.y - before.y - move.y,
    width: after.width,
    ...(hasOwnHeight && { height: after.height })
  }
  for (const [key, value] of Object.entries(place)) if (!isClose(copy[key as 'x'], value)) patch[key] = value
  return patch
}

/** The operations that bring one copy up to date. */
function updateCopy(before: Scene, after: Scene, original: ElementId, root: ElementId): Operation[] {
  const [had, has] = [withDescendants(before, [original]), withDescendants(after, [original])]
  if (isSame(had, has) && has.every((id) => before.elements[id] === after.elements[id])) return []
  const move = wholeMove(before, after, has)
  const inCopy = withDescendants(after, [root])
  const parts = new Map<ElementId, ElementId>()
  for (const id of inCopy) {
    const { linkedTo } = after.elements[id]!
    if (linkedTo && !parts.has(linkedTo)) parts.set(linkedTo, id)
  }
  const attach = (attachment: Attachment | null) => {
    const id = attachment && parts.get(attachment.id)
    return id ? { ...attachment, id } : null
  }

  const added = has.filter((id) => !before.elements[id] || !had.includes(id)).filter((id) => !parts.has(id))
  const patches: Record<ElementId, ElementPatch> = {}
  let shift: Point | null = null
  for (const id of has) {
    const [a, b, copy] = [before.elements[id], after.elements[id]!, after.elements[parts.get(id) ?? '']]
    if (!a || !copy) continue
    if (b.kind !== 'group' && b.kind !== 'arrow') shift ??= { x: copy.x - a.x - move.x, y: copy.y - a.y - move.y }
    const patch = follow({ before: a, after: b, copy }, move, attach)
    if (Object.keys(patch).length > 0) patches[copy.id] = patch
  }
  const operations: Operation[] = updates(completePatches(after, patches))

  const { x: dx, y: dy } = shift ?? { x: 0, y: 0 }
  for (const id of added) parts.set(id, crypto.randomUUID())
  const slide = (p: Point) => ({ x: p.x + dx, y: p.y + dy })
  added.forEach((id, i) => {
    const element = after.elements[id]!
    operations.push({
      type: 'add',
      index: after.order.length + i,
      element: {
        ...element,
        ...slide(element),
        id: parts.get(id)!,
        linkedTo: id,
        parent: (element.parent && parts.get(element.parent)) ?? root,
        points: element.points.map(slide),
        path: element.path.map(slide),
        startAttachment: attach(element.startAttachment),
        endAttachment: attach(element.endAttachment)
      }
    })
  })
  const gone = had.filter((id) => !has.includes(id) && parts.has(id)).map((id) => parts.get(id)!)
  if (gone.length > 0) operations.push(...removeOperations(applyOperations(after, operations).scene, gone))

  const isRearranged = !isSame(had, has) || has.some((id) => before.elements[id]!.parent !== after.elements[id]!.parent)
  if (!isRearranged) return operations
  const next = applyOperations(after, operations).scene
  const arranged = restructure(next, (children) => {
    const lists = has
      .filter((id) => isContainer(after.elements[id]!.kind) && next.elements[parts.get(id) ?? ''])
      .map((id) => ({
        container: parts.get(id)!,
        list: has.flatMap((other) => {
          const part = parts.get(other)
          return after.elements[other]!.parent === id && part && next.elements[part] ? [part] : []
        })
      }))
    const placed = new Set(lists.flatMap(({ list }) => list))
    for (const [key, list] of children) children.set(key, list.filter((id) => !placed.has(id)))
    // Whatever was added to the copy itself stays in front.
    for (const { container, list } of lists) children.set(container, [...list, ...children.get(container)!])
  })
  return [...operations, ...arranged]
}

const updates = (patches: Patches): Operation[] =>
  Object.entries(patches).map(([id, patch]) => ({ type: 'update', id, patch }))

/** When an original is deleted, its first copy takes its place. */
function replaceOriginal(after: Scene, original: ElementId, copies: readonly ElementId[]): Operation[] {
  const [first] = copies
  const successor = new Map<ElementId, ElementId>()
  for (const id of withDescendants(after, [first!])) {
    const { linkedTo } = after.elements[id]!
    if (linkedTo) successor.set(linkedTo, id)
  }
  const isWholeGone = [...successor.keys()].every((id) => !after.elements[id])
  return withDescendants(after, copies).flatMap((id): Operation[] => {
    const { linkedTo } = after.elements[id]!
    if (!linkedTo) return []
    // Ungrouping an original leaves its parts, which stay linked one by one.
    if (!isWholeGone) return linkedTo === original ? [{ type: 'update', id, patch: { linkedTo: null } }] : []
    const next = successor.get(linkedTo)
    return [{ type: 'update', id, patch: { linkedTo: next && next !== id ? next : null } }]
  })
}

/** Works out what linked copies have to change after their originals did. */
function linkOperations(before: Scene, after: Scene): Operation[] {
  const roots = before.order.filter((id) => before.elements[id]!.linkedTo && after.elements[id] && isCopyRoot(before, id))
  const orphans = new Map<ElementId, ElementId[]>()
  const operations: Operation[] = []
  let scene = after
  for (const root of roots) {
    const original = before.elements[root]!.linkedTo!
    // Skips links that were already broken, or were broken by this very change.
    if (!before.elements[original] || scene.elements[root]?.linkedTo !== original) continue
    if (!after.elements[original]) {
      orphans.set(original, [...(orphans.get(original) ?? []), root])
      continue
    }
    // Something can't be a copy of what it's inside, or it would grow forever.
    if (ancestorsOf(after, root).includes(original) || ancestorsOf(after, original).includes(root)) continue
    const update = updateCopy(before, { ...scene, elements: scene.elements }, original, root)
    operations.push(...update)
    scene = applyOperations(scene, update).scene
  }
  for (const [original, copies] of orphans) {
    const update = replaceOriginal(scene, original, copies)
    operations.push(...update)
    scene = applyOperations(scene, update).scene
  }
  return operations
}

/** Copies of copies take a few rounds. The limit is only for links that go round in a circle. */
const maximumRounds = 8

export function followLinks(before: Scene, after: Scene): Operation[] {
  const all: Operation[] = []
  if (!before.order.some((id) => before.elements[id]!.linkedTo)) return all
  for (let round = 0; round < maximumRounds; round++) {
    const operations = linkOperations(before, after)
    if (operations.length === 0) break
    all.push(...operations)
    ;[before, after] = [after, applyOperations(after, operations).scene]
  }
  return all
}
