import { boundsOf, boundsOfPoints, type Point } from '../scene/geometry'
import type { Attachment, ElementId, ElementPatch, Scene, SceneElement } from '../scene/model'
import { completePatch } from '../text/layout'
import { attachedPoint, attachmentOnNewShape, canAttachTo, sideOf } from './attach'
import { curve, elbowLegs, simplify } from './routing'
import { shapeAs, squarePath } from './square'

type Lookup = (id: ElementId) => SceneElement | undefined
export type Patches = Readonly<Record<ElementId, ElementPatch>>

function resolve(attachment: Attachment | null, lookup: Lookup): { attachment: Attachment; target: SceneElement } | null {
  const target = attachment && lookup(attachment.id)
  return target && canAttachTo(target) ? { attachment, target } : null
}

function squareRoute(arrow: SceneElement, lookup: Lookup): Point[] {
  const start = resolve(arrow.startAttachment, lookup)
  const end = resolve(arrow.endAttachment, lookup)
  const startSide = start && sideOf(start.attachment, start.target)
  const endSide = end && sideOf(end.attachment, end.target)
  const { points, squareFrom } = arrow
  const shaped = squareFrom && squarePath(points, squareFrom, startSide, endSide)
  if (shaped) return shaped
  const through = squareFrom ? [points[0]!, points.at(-1)!] : points
  return simplify(elbowLegs(through, startSide, endSide, [start, end].flatMap((e) => (e ? [boundsOf(e.target)] : []))).flat())
}

/** Works out everything about an arrow that depends on its points and the shapes it's attached to. */
export function solveArrow(arrow: SceneElement, lookup: Lookup): ElementPatch {
  const start = resolve(arrow.startAttachment, lookup)
  const end = resolve(arrow.endAttachment, lookup)
  const points = [...arrow.points]
  if (start) points[0] = attachedPoint(start.target, start.attachment)
  if (end) points[points.length - 1] = attachedPoint(end.target, end.attachment)
  const attachments = { startAttachment: start?.attachment ?? null, endAttachment: end?.attachment ?? null }

  const solved = { ...arrow, points, ...attachments }
  const path =
    arrow.route === 'straight'
      ? points
      : arrow.route === 'curved'
        ? curve(points, start && sideOf(start.attachment, start.target), end && sideOf(end.attachment, end.target))
        : squareRoute(solved, lookup)
  return { points, path, ...attachments, ...boundsOfPoints(path) }
}

const isShift = (from: SceneElement, to: SceneElement) =>
  from.width === to.width && from.height === to.height && from.rotation === to.rotation

/**
 * Fills in what follows from a change: text boxes take their new height, and arrows stay attached
 * to shapes that moved.
 */
export function completePatches(scene: Scene, patches: Patches): Patches {
  const result: Record<ElementId, ElementPatch> = {}
  for (const [id, patch] of Object.entries(patches)) {
    const element = scene.elements[id]
    if (element) result[id] = completePatch(element, patch)
  }
  const lookup: Lookup = (id) => {
    const element = scene.elements[id]
    return element && result[id] ? { ...element, ...result[id] } : element
  }
  const changed = new Set(Object.keys(result))

  for (const id of scene.order) {
    const arrow = scene.elements[id]!
    if (arrow.kind !== 'arrow') continue
    const targets = [arrow.startAttachment?.id, arrow.endAttachment?.id]
    if (!changed.has(id) && !targets.some((target) => target && changed.has(target))) continue

    let next = lookup(id)!
    for (const key of ['startAttachment', 'endAttachment'] as const) {
      const attachment = next[key]
      const [before, after] = attachment ? [scene.elements[attachment.id], lookup(attachment.id)] : []
      if (attachment && before && after && before.kind !== after.kind) next = { ...next, [key]: attachmentOnNewShape(attachment, before, after) }
    }
    // Hold the bends where they are, so that moving a shape only changes the stretches next to it.
    if (!result[id] && arrow.route === 'elbow' && !arrow.squareFrom && arrow.points.length > 2) {
      next = { ...next, ...shapeAs(arrow.path) }
    }
    // When both shapes move together, the bends between them come along.
    const [a, b] = targets.map((target) => target && { from: scene.elements[target], to: lookup(target) })
    if (!result[id] && a && b && a.from && a.to && b.from && b.to && isShift(a.from, a.to) && isShift(b.from, b.to)) {
      const [dx, dy] = [a.to.x - a.from.x, a.to.y - a.from.y]
      if (b.to.x - b.from.x === dx && b.to.y - b.from.y === dy) {
        next = { ...next, points: next.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) }
      }
    }
    result[id] = { ...result[id], squareFrom: next.squareFrom, ...solveArrow(next, lookup) }
  }
  return result
}
