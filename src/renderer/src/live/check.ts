import { settleOperations } from '../editor/bump'
import { keyOf, markableSections } from '../scene/marking'
import type { ElementId, ElementPatch } from '../scene/model'
import { parseMarking, parseSettings } from '../scene/settings'
import { parseElements } from '../scene/validate'
import { parseVersions } from '../scene/versions'
import { applyChange, isEqual, own, sceneOfDocument, type Change, type ListChange, type LiveDocument } from './change'
import { mergeText } from './mergeText'
import { between, isPosition, orderOfPositions, type Position } from './positions'

const longestId = 200
/** Not the name of something that every object has. */
const isId = (value: unknown): value is string => typeof value === 'string' && value !== '' && value.length <= longestId && !(value in {})
const objectOf = (value: unknown) => (typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {}) as Record<string, unknown>
const idsOf = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter(isId))] : [])

function checkList<T extends { readonly id: string }>(input: unknown, parse: (items: unknown) => readonly T[]): ListChange<T> {
  const { set, removed, order } = objectOf(input)
  return { set: parse(set).filter(({ id }) => isId(id)), removed: idsOf(removed), order: Array.isArray(order) ? idsOf(order) : null }
}

/** Rebuilds a change that came from outside, leaving out what makes no sense, and with texts already combined. */
export function checkChange(document: LiveDocument, input: unknown): Change {
  const source = objectOf(input)
  const [patches, texts, wanted] = [objectOf(source.updated), objectOf(source.texts), objectOf(source.positions)]
  const added = parseElements(source.added).filter(({ id }) => isId(id) && !own(document.elements, id))
  const updated: Record<ElementId, ElementPatch> = {}
  for (const id of Object.keys(patches)) {
    const element = isId(id) ? own(document.elements, id) : undefined
    if (!element) continue
    const patch = objectOf(patches[id]) as ElementPatch
    const before = own(texts, id)
    const text = typeof before === 'string' && typeof patch.text === 'string' ? { text: mergeText(before, patch.text, element.text) } : {}
    const [checked] = parseElements([{ ...element, ...patch, ...text, id }])
    if (!checked) continue
    const values = Object.entries(checked).filter(([key, value]) => key !== 'path' && !isEqual(value, element[key as keyof typeof element]))
    if (values.length > 0) updated[id] = Object.fromEntries(values)
  }

  const isThere = (id: ElementId) => !!own(document.elements, id) || added.some((element) => element.id === id)
  const positions: Record<ElementId, Position> = Object.fromEntries(Object.entries(wanted).filter((entry): entry is [string, Position] => isPosition(entry[1]) && isThere(entry[0])))
  let top = orderOfPositions([...Object.values(document.positions), ...Object.values(positions)]).at(-1) ?? null
  for (const { id } of added) if (!own(positions, id)) positions[id] = top = between(top, null)

  return {
    added,
    removed: idsOf(source.removed).filter((id) => own(document.elements, id)),
    updated,
    positions,
    texts: {},
    ...('marking' in source ? { marking: parseMarking(source.marking) } : {}),
    ...('template' in source ? { template: parseSettings({ template: source.template }).template } : {}),
    ...('layerSets' in source ? { layerSets: checkList(source.layerSets, (layerSets) => parseSettings({ layerSets }).layerSets) } : {}),
    ...('versions' in source ? { versions: checkList(source.versions, parseVersions) } : {})
  }
}

const boxKeys = ['x', 'y', 'width', 'height'] as const

/**
 * Adds what keeps the drawing sound after changes that were made at the same time: sections don't end
 * up on top of each other, and none is classified higher than the drawing. `accepted` goes from the
 * lowest classification to the highest.
 */
export function withRepairs(document: LiveDocument, change: Change, accepted: readonly string[], isConcurrent: boolean): Change {
  const isSection = (id: ElementId) => own(document.elements, id)?.kind === 'section'
  const movesSections = change.added.some(({ kind }) => kind === 'section') || Object.entries(change.updated).some(([id, patch]) => isSection(id) && boxKeys.some((key) => patch[key] !== undefined))
  const changesMarkings = change.marking !== undefined || change.added.some(({ marking }) => marking) || Object.values(change.updated).some(({ marking }) => marking)
  if (!changesMarkings && !(isConcurrent && movesSections)) return change

  const after = sceneOfDocument(applyChange(document, change))
  if (changesMarkings) {
    const rank = (text: string) => accepted.indexOf(keyOf(text))
    const highest = markableSections(after).reduce((top, { marking }) => (marking && rank(marking.text) > rank(top?.text ?? '') ? marking : top), after.settings.marking)
    if (!isEqual(highest, after.settings.marking)) change = { ...change, marking: highest }
  }
  if (!isConcurrent || !movesSections) return change

  const added = new Map(change.added.map((element) => [element.id, element]))
  const updated: Record<ElementId, ElementPatch> = { ...change.updated }
  for (const operation of settleOperations(sceneOfDocument(document), after)) {
    if (operation.type !== 'update') continue
    const patch = operation.patch
    const element = added.get(operation.id)
    if (element) added.set(operation.id, { ...element, ...patch })
    else updated[operation.id] = { ...updated[operation.id], ...patch }
  }
  return { ...change, added: [...added.values()], updated }
}
