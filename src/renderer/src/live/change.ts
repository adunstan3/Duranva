import type { ElementId, ElementPatch, Scene, SceneElement } from '../scene/model'
import type { LayerSet, Marking, Settings } from '../scene/settings'
import type { Version } from '../scene/versions'
import { sceneFromElements } from '../scene/validate'
import { mergeText } from './mergeText'
import { positionsFor, type Position } from './positions'

/**
 * A drawing while people work on it together. Unlike in a scene, nothing depends on anything else, so
 * changes to different things can be made in any order. The scene that everyone sees follows from it.
 */
export interface LiveDocument {
  readonly elements: Readonly<Record<ElementId, SceneElement>>
  readonly positions: Readonly<Record<ElementId, Position>>
  readonly settings: Settings
}

export interface ListChange<T> {
  readonly set: readonly T[]
  readonly removed: readonly string[]
  /** Null if it stays the same. */
  readonly order: readonly string[] | null
}

/** What one step does. Two people's changes only meet where both set the same property. */
export interface Change {
  readonly added: readonly SceneElement[]
  readonly removed: readonly ElementId[]
  readonly updated: Readonly<Record<ElementId, ElementPatch>>
  readonly positions: Readonly<Record<ElementId, Position>>
  /** The words that were there before, for elements whose text is updated. */
  readonly texts: Readonly<Record<ElementId, string>>
  readonly marking?: Marking | null
  readonly template?: string | null
  readonly layerSets?: ListChange<LayerSet>
  readonly versions?: ListChange<Version>
}

export const noChange: Change = { added: [], removed: [], updated: {}, positions: {}, texts: {} }

const isEmptyObject = (value: object) => Object.keys(value).length === 0

export const isNothing = ({ added, removed, updated, positions, marking, template, layerSets, versions }: Change): boolean =>
  added.length === 0 &&
  removed.length === 0 &&
  isEmptyObject(updated) &&
  isEmptyObject(positions) &&
  [marking, template, layerSets, versions].every((value) => value === undefined)

/** For plain data. */
export function isEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false
  const [first, second] = [a as Record<string, unknown>, b as Record<string, unknown>]
  const keys = Object.keys(first)
  return keys.length === Object.keys(second).length && keys.every((key) => Object.hasOwn(second, key) && isEqual(first[key], second[key]))
}

/** Works for names that every object has something under, too. */
export const own = <T>(record: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(record, key) ? record[key] : undefined)

export function orderOf({ elements, positions }: LiveDocument): ElementId[] {
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  return Object.keys(elements).sort((a, b) => compare(positions[a] ?? '', positions[b] ?? '') || compare(a, b))
}

export const documentOf = ({ elements, order, settings }: Scene): LiveDocument => ({ elements, positions: positionsFor(order, {}), settings })

/**
 * What people see. Repairs what separate changes can break together, such as a shape in a group that
 * someone else removed, in the same way for everyone. Keeps what's the same as in `previous`, so that
 * only the rest is drawn again.
 */
export function sceneOfDocument(document: LiveDocument, previous?: Scene): Scene {
  const scene = sceneFromElements(orderOf(document).map((id) => document.elements[id]!), document.settings)
  if (!previous) return scene
  const elements = Object.fromEntries(
    Object.entries(scene.elements).map(([id, element]) => {
      const old = own(previous.elements, id)
      return [id, old && isEqual(old, element) ? old : element]
    })
  )
  return { ...scene, elements }
}

function changedValues(before: SceneElement, after: SceneElement): ElementPatch {
  // The path always follows from the rest.
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => key !== 'path' && key !== 'id' && !isEqual(value, before[key as keyof SceneElement])))
}

function listChange<T extends { readonly id: string }>(before: readonly T[], after: readonly T[]): ListChange<T> | null {
  if (before === after) return null
  const old = new Map(before.map((item) => [item.id, item]))
  const kept = new Set(after.map(({ id }) => id))
  const set = after.filter((item) => old.get(item.id) !== item && !isEqual(old.get(item.id), item))
  const removed = before.filter(({ id }) => !kept.has(id)).map(({ id }) => id)
  const order = after.map(({ id }) => id)
  const isMoved = !isEqual(before.filter(({ id }) => kept.has(id)).map(({ id }) => id), order.filter((id) => old.has(id)))
  return set.length > 0 || removed.length > 0 || isMoved ? { set, removed, order: isMoved || set.some(({ id }) => !old.has(id)) ? order : null } : null
}

/** What turns one scene into the other. `positions` are those of the elements that are there. */
export function changeBetween(before: Scene, after: Scene, positions: LiveDocument['positions']): Change {
  const added = after.order.filter((id) => !own(before.elements, id)).map((id) => after.elements[id]!)
  const removed = before.order.filter((id) => !own(after.elements, id))
  const updated: Record<ElementId, ElementPatch> = {}
  const texts: Record<ElementId, string> = {}
  for (const id of after.order) {
    const [old, element] = [own(before.elements, id), after.elements[id]!]
    if (!old || old === element) continue
    const patch = changedValues(old, element)
    if (isEmptyObject(patch)) continue
    updated[id] = patch
    if (patch.text !== undefined) texts[id] = old.text
  }
  const gone = new Set(removed)
  const isMoved = added.length > 0 || !isEqual(before.order.filter((id) => !gone.has(id)), after.order)
  const [was, is] = [before.settings, after.settings]
  const layerSets = listChange(was.layerSets, is.layerSets)
  const versions = listChange(was.versions, is.versions)
  return {
    added,
    removed,
    updated,
    texts,
    positions: isMoved ? positionsFor(after.order, positions) : {},
    ...(isEqual(was.marking, is.marking) ? {} : { marking: is.marking }),
    ...(was.template === is.template ? {} : { template: is.template }),
    ...(layerSets ? { layerSets } : {}),
    ...(versions ? { versions } : {})
  }
}

function applyList<T extends { readonly id: string }>(list: readonly T[], { set, removed, order }: ListChange<T>): readonly T[] {
  const items = new Map(list.map((item) => [item.id, item]))
  for (const item of set) items.set(item.id, item)
  for (const id of removed) items.delete(id)
  if (!order) return [...items.values()]
  const wanted = new Set(order)
  return [...order.flatMap((id) => items.get(id) ?? []), ...[...items.values()].filter(({ id }) => !wanted.has(id))]
}

/** Makes a change, also if others have changed the document since. What it says about things that are gone is ignored. */
export function applyChange(document: LiveDocument, change: Change): LiveDocument {
  const { marking, template, layerSets, versions } = change
  let { settings } = document
  if (marking !== undefined) settings = { ...settings, marking }
  if (template !== undefined) settings = { ...settings, template }
  if (layerSets) settings = { ...settings, layerSets: applyList(settings.layerSets, layerSets) }
  if (versions) settings = { ...settings, versions: applyList(settings.versions, versions) }

  const elements = { ...document.elements }
  const positions = { ...document.positions }
  for (const element of change.added) if (!own(elements, element.id)) elements[element.id] = element
  for (const [id, patch] of Object.entries(change.updated)) {
    const element = own(elements, id)
    if (!element) continue
    const before = own(change.texts, id)
    const text = patch.text !== undefined && before !== undefined ? { text: mergeText(before, patch.text, element.text) } : {}
    elements[id] = { ...element, ...patch, ...text }
  }
  for (const [id, position] of Object.entries(change.positions)) if (own(elements, id)) positions[id] = position
  for (const id of change.removed) {
    delete elements[id]
    delete positions[id]
  }
  return { elements, positions, settings }
}

function undoList<T extends { readonly id: string }>(change: ListChange<T>, before: readonly T[], now: readonly T[]): ListChange<T> | null {
  const [old, current] = [new Map(before.map((item) => [item.id, item])), new Map(now.map((item) => [item.id, item]))]
  const set = [
    ...change.set.flatMap((item) => (old.has(item.id) && isEqual(current.get(item.id), item) ? [old.get(item.id)!] : [])),
    ...change.removed.flatMap((id) => (old.has(id) && !current.has(id) ? [old.get(id)!] : []))
  ]
  const removed = change.set.filter(({ id }) => !old.has(id) && current.has(id)).map(({ id }) => id)
  const order = change.order || change.removed.length > 0 ? before.map(({ id }) => id) : null
  return set.length > 0 || removed.length > 0 || change.order ? { set, removed, order } : null
}

/**
 * Takes back a change that was made to `before`. What someone else has changed since stays as it is
 * now, so that nobody undoes the work of others.
 */
export function undoChange(change: Change, before: LiveDocument, now: LiveDocument): Change {
  const updated: Record<ElementId, ElementPatch> = {}
  const texts: Record<ElementId, string> = {}
  for (const [id, patch] of Object.entries(change.updated)) {
    const [old, current] = [own(before.elements, id), own(now.elements, id)]
    if (!old || !current) continue
    const mine = Object.entries(patch).filter(([key, value]) => key !== 'text' && isEqual(current[key as keyof SceneElement], value))
    const back: Record<string, unknown> = Object.fromEntries(mine.map(([key]) => [key, old[key as keyof SceneElement]]))
    if (patch.text !== undefined) {
      const text = mergeText(patch.text, old.text, current.text)
      if (text !== current.text) {
        back.text = text
        texts[id] = current.text
      }
    }
    if (!isEmptyObject(back)) updated[id] = back
  }
  const added = change.removed.flatMap((id) => (own(before.elements, id) && !own(now.elements, id) ? [before.elements[id]!] : []))
  const isNew = new Set(change.added.map(({ id }) => id))
  const moved = Object.entries(change.positions).filter(([id, position]) => !isNew.has(id) && own(now.positions, id) === position && own(before.positions, id))
  const layerSets = change.layerSets && undoList(change.layerSets, before.settings.layerSets, now.settings.layerSets)
  const versions = change.versions && undoList(change.versions, before.settings.versions, now.settings.versions)
  return {
    added,
    removed: [...isNew].filter((id) => own(now.elements, id)),
    updated,
    texts,
    positions: Object.fromEntries([...moved.map(([id]) => id), ...added.map(({ id }) => id)].map((id) => [id, before.positions[id]!])),
    ...(change.marking !== undefined && isEqual(change.marking, now.settings.marking) ? { marking: before.settings.marking } : {}),
    ...(change.template !== undefined && change.template === now.settings.template ? { template: before.settings.template } : {}),
    ...(layerSets ? { layerSets } : {}),
    ...(versions ? { versions } : {})
  }
}

/** The pictures that a change needs. */
export const picturesIn = ({ added, updated, versions }: Change): string[] => [
  ...new Set([...added, ...Object.values(updated), ...(versions?.set.flatMap(({ elements }) => elements) ?? [])].flatMap(({ asset }) => asset ?? []))
]

export const picturesOf = ({ elements, settings }: LiveDocument): string[] =>
  picturesIn({ ...noChange, added: Object.values(elements), versions: { set: settings.versions, removed: [], order: null } })
