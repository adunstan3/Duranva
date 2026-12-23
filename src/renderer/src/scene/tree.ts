import {
  applyOperations,
  type ElementId,
  type ElementKind,
  type Operation,
  type Scene,
  type SceneElement
} from './model'

/**
 * Elements form a tree through `parent`. The drawing order lists each container directly before
 * everything inside it, so the whole tree can be drawn from one flat list.
 */
export const isContainer = (kind: ElementKind) => kind === 'group'

type Parent = ElementId | null

export function childrenOf(scene: Scene, parent: Parent): ElementId[] {
  return scene.order.filter((id) => scene.elements[id]!.parent === parent)
}

export function ancestorsOf(scene: Scene, id: ElementId): ElementId[] {
  const ancestors: ElementId[] = []
  let parent = scene.elements[id]?.parent
  while (parent) {
    ancestors.push(parent)
    parent = scene.elements[parent]?.parent
  }
  return ancestors
}

const hasOrInherits = (scene: Scene, id: ElementId, flag: 'locked' | 'hidden') =>
  [id, ...ancestorsOf(scene, id)].some((each) => scene.elements[each]![flag])

export const isLocked = (scene: Scene, id: ElementId) => hasOrInherits(scene, id, 'locked')
export const isHidden = (scene: Scene, id: ElementId) => hasOrInherits(scene, id, 'hidden')

/** The given elements and everything inside them, back to front. */
export function withDescendants(scene: Scene, ids: readonly ElementId[]): ElementId[] {
  const wanted = new Set(ids)
  return scene.order.filter((id) => wanted.has(id) || ancestorsOf(scene, id).some((a) => wanted.has(a)))
}

/** Drops elements that are already covered by a container in the same list. Back to front. */
export function outermost(scene: Scene, ids: readonly ElementId[]): ElementId[] {
  const wanted = new Set(ids)
  return scene.order.filter((id) => wanted.has(id) && !ancestorsOf(scene, id).some((a) => wanted.has(a)))
}

/** Groups have no appearance of their own. */
export function drawablesIn(scene: Scene, ids: readonly ElementId[]): SceneElement[] {
  return withDescendants(scene, ids)
    .map((id) => scene.elements[id]!)
    .filter((e) => e.kind !== 'group')
}

export function visibleElements(scene: Scene): SceneElement[] {
  return scene.order.map((id) => scene.elements[id]!).filter((e) => e.kind !== 'group' && !isHidden(scene, e.id))
}

/** From the outermost group around an element down to the element itself. */
function groupPath(scene: Scene, id: ElementId): ElementId[] {
  const path = [id]
  for (const ancestor of ancestorsOf(scene, id)) {
    if (scene.elements[ancestor]!.kind !== 'group') break
    path.unshift(ancestor)
  }
  return path
}

/** Clicking selects the whole group, unless something inside that group is already selected. */
export function clickTarget(scene: Scene, id: ElementId, selection: readonly ElementId[]): ElementId {
  const path = groupPath(scene, id)
  const openGroups = new Set(selection.map((selected) => scene.elements[selected]?.parent))
  const deepest = path.findLastIndex((step) => openGroups.has(step))
  return path[deepest + 1] ?? id
}

/** Double-clicking a selected group goes one level into it. Returns null when there's no deeper level. */
export function nextLevelTarget(scene: Scene, id: ElementId, selection: readonly ElementId[]): ElementId | null {
  const path = groupPath(scene, id)
  const current = path.findLastIndex((step) => selection.includes(step))
  return path[current + 1] ?? null
}

/** Edits the lists of siblings, and returns the operations that turn the scene's tree into the result. */
export function restructure(scene: Scene, edit: (children: Map<Parent, ElementId[]>) => void = () => {}): Operation[] {
  const children = new Map<Parent, ElementId[]>([[null, []]])
  for (const id of scene.order) {
    const { kind, parent } = scene.elements[id]!
    if (isContainer(kind) && !children.has(id)) children.set(id, [])
    if (!children.has(parent)) children.set(parent, [])
    children.get(parent)!.push(id)
  }
  edit(children)

  const operations: Operation[] = []
  const order: ElementId[] = []
  const visit = (parent: Parent) => {
    for (const id of children.get(parent) ?? []) {
      order.push(id)
      if (scene.elements[id]!.parent !== parent) operations.push({ type: 'update', id, patch: { parent } })
      visit(id)
    }
  }
  visit(null)

  const current = [...scene.order]
  order.forEach((id, index) => {
    if (current[index] === id) return
    current.splice(current.indexOf(id), 1)
    current.splice(index, 0, id)
    operations.push({ type: 'reorder', id, index })
  })
  return operations
}

/** Removes elements with their contents, and any group that would be left empty. */
export function removeOperations(scene: Scene, ids: readonly ElementId[]): Operation[] {
  const removed = new Set(withDescendants(scene, ids))
  let changed = true
  while (changed) {
    changed = false
    for (const id of scene.order) {
      if (removed.has(id) || scene.elements[id]!.kind !== 'group') continue
      if (childrenOf(scene, id).every((child) => removed.has(child))) {
        removed.add(id)
        changed = true
      }
    }
  }
  // Arrows that pointed at something removed stay where they are, but let go of it.
  const detached = scene.order.flatMap((id): Operation[] => {
    const { startAttachment: start, endAttachment: end } = scene.elements[id]!
    if (removed.has(id)) return []
    const patch = {
      ...(start && removed.has(start.id) && { startAttachment: null }),
      ...(end && removed.has(end.id) && { endAttachment: null })
    }
    return Object.keys(patch).length > 0 ? [{ type: 'update', id, patch }] : []
  })
  return [...detached, ...[...removed].map((id): Operation => ({ type: 'remove', id }))]
}

export function groupOperations(scene: Scene, ids: readonly ElementId[], group: SceneElement): Operation[] {
  const members = outermost(scene, ids)
  const front = members.at(-1)
  if (!front) return []
  const parent = scene.elements[front]!.parent
  const add: Operation = { type: 'add', element: { ...group, parent }, index: scene.order.length }
  const withGroup = applyOperations(scene, [add]).scene
  const moved = restructure(withGroup, (children) => {
    const siblings = children.get(parent)!
    siblings.pop()
    siblings.splice(siblings.indexOf(front) + 1, 0, group.id)
    for (const [key, list] of children) children.set(key, list.filter((id) => !members.includes(id)))
    children.set(group.id, members)
  })
  const grouped = applyOperations(withGroup, moved).scene
  return [add, ...moved, ...removeOperations(grouped, [])]
}

export function ungroupOperations(scene: Scene, groups: readonly ElementId[]): Operation[] {
  const moved = restructure(scene, (children) => {
    for (const group of groups) {
      const siblings = children.get(scene.elements[group]!.parent)!
      siblings.splice(siblings.indexOf(group) + 1, 0, ...children.get(group)!)
      children.set(group, [])
    }
  })
  return [...moved, ...groups.map((id) => ({ type: 'remove' as const, id }))]
}

export type Arrangement = 'front' | 'forward' | 'backward' | 'back'

/** Changes depth among siblings, so grouped elements stay in their group. */
export function arrangeOperations(scene: Scene, ids: readonly ElementId[], arrangement: Arrangement): Operation[] {
  const moving = new Set(outermost(scene, ids))
  return restructure(scene, (children) => {
    for (const [parent, list] of children) {
      if (!list.some((id) => moving.has(id))) continue
      const [picked, rest] = [list.filter((id) => moving.has(id)), list.filter((id) => !moving.has(id))]
      if (arrangement === 'front') children.set(parent, [...rest, ...picked])
      else if (arrangement === 'back') children.set(parent, [...picked, ...rest])
      else {
        const next = [...list]
        const forward = arrangement === 'forward'
        if (forward) next.reverse()
        for (let i = 1; i < next.length; i++) {
          if (moving.has(next[i]!) && !moving.has(next[i - 1]!)) [next[i - 1], next[i]] = [next[i]!, next[i - 1]!]
        }
        children.set(parent, forward ? next.reverse() : next)
      }
    }
  })
}

export type DropPosition = 'above' | 'below' | 'inside'

/** Moves elements next to or into another one. "Above" means in front of it, as in the Layers panel. */
export function moveInTreeOperations(
  scene: Scene,
  ids: readonly ElementId[],
  target: ElementId,
  position: DropPosition
): Operation[] {
  const moving = outermost(scene, ids)
  if (withDescendants(scene, moving).includes(target)) return []
  const moved = restructure(scene, (children) => {
    for (const [key, list] of children) children.set(key, list.filter((id) => !moving.includes(id)))
    if (position === 'inside') children.get(target)!.push(...moving)
    else {
      const siblings = children.get(scene.elements[target]!.parent)!
      siblings.splice(siblings.indexOf(target) + (position === 'above' ? 1 : 0), 0, ...moving)
    }
  })
  return [...moved, ...removeOperations(applyOperations(scene, moved).scene, [])]
}
