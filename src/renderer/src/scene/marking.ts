import type { ElementId, Scene, SceneElement } from './model'
import { markings, parseMarking, type Marking, type Settings } from './settings'
import { ancestorsOf } from './tree'
import type { Version } from './versions'

/** One that the user added. They're listed from lowest to highest. */
export interface CustomMarking extends Marking {
  /** The provided marking that this is above. Null if it's below all of them. */
  readonly after: string | null
}

/** For classifications of the user's own, until they choose another. */
export const customColour = '#C8102E'

const topSecret = markings.at(-1)!.text
const belowTopSecret = markings.at(-2)!.text
const maximumCustom = 100

export const keyOf = (text: string) => text.trim().toUpperCase()
export const isSameText = (a: Marking | null, b: Marking | null) => !!a && !!b && keyOf(a.text) === keyOf(b.text)
export const providedMarking = (text: string): Marking | undefined => markings.find((m) => m.text === keyOf(text))
/** Whether it has no place on an unclassified network, as far as the app can tell. It can't for the user's own. */
export const isSensitive = ({ text }: Marking): boolean => !['UNCLASSIFIED', 'CUI'].includes(keyOf(text))
export const isSameMarking = (a: Marking | null, b: Marking | null) => a?.text === b?.text && a?.colour === b?.colour

/** Above everything provided but TOP SECRET, unless it's a kind of TOP SECRET itself. */
const usualPlace = (text: string) => (keyOf(text).startsWith(topSecret) ? topSecret : belowTopSecret)

/** Every classification to choose from, from lowest to highest. */
export const markingsInOrder = (custom: readonly CustomMarking[]): Marking[] =>
  [null, ...markings].flatMap((provided) => [...(provided ? [provided] : []), ...custom.filter((m) => m.after === (provided?.text ?? null))])

/** Remembers a classification in capitals, above the user's others. One with the same words gets its colour. */
export function withCustom(custom: readonly CustomMarking[], { text, colour }: Marking): CustomMarking[] {
  if (providedMarking(text)) return [...custom]
  const added = { text: keyOf(text), colour }
  if (custom.some((m) => isSameText(m, added))) return custom.map((m) => (isSameText(m, added) ? { ...m, ...added } : m))
  return [...custom, { ...added, after: usualPlace(text) }]
}

/** Moves one of the user's own just below or above another one. The provided ones never move. */
export function moveCustom(custom: readonly CustomMarking[], moved: Marking, target: Marking, side: 'below' | 'above'): CustomMarking[] {
  if (isSameText(moved, target) || !custom.some((m) => isSameText(m, moved))) return [...custom]
  const order = markingsInOrder(custom).filter((m) => !isSameText(m, moved))
  order.splice(order.findIndex((m) => isSameText(m, target)) + (side === 'above' ? 1 : 0), 0, moved)
  let after: string | null = null
  return order.flatMap(({ text, colour }): CustomMarking[] => {
    if (!providedMarking(text)) return [{ text, colour, after }]
    after = text
    return []
  })
}

/** Checks what was saved. */
export function parseCustomMarkings(input: unknown): CustomMarking[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  return input.slice(0, maximumCustom).flatMap((raw: unknown): CustomMarking[] => {
    const marking = parseMarking(raw)
    if (!marking || providedMarking(marking.text) || seen.has(keyOf(marking.text))) return []
    seen.add(keyOf(marking.text))
    const { after } = raw as Record<string, unknown>
    const isPlace = after === null || markings.some((m) => m.text === after)
    return [{ ...marking, text: keyOf(marking.text), after: isPlace ? (after as string | null) : usualPlace(marking.text) }]
  })
}

/** One from somebody else's drawing counts as if it had just been added. */
function rankOf(marking: Marking, custom: readonly CustomMarking[]): number {
  const order = markingsInOrder(custom)
  const found = order.findIndex((m) => isSameText(m, marking))
  if (found >= 0) return found
  const place = usualPlace(marking.text)
  return order.findIndex((m) => m.text === place) + custom.filter((m) => m.after === place).length + 0.5
}

/** Between two that the user hasn't ordered, one that adds something to the other is the higher one. */
export function isHigher(marking: Marking, other: Marking | null, custom: readonly CustomMarking[] = []): boolean {
  if (!other) return true
  const [rank, otherRank] = [rankOf(marking, custom), rankOf(other, custom)]
  if (rank !== otherRank) return rank > otherRank
  const [text, start] = [keyOf(marking.text), keyOf(other.text)]
  return text !== start && text.startsWith(start)
}

/** What a section shows: its own classification, or else that of the drawing. */
export const markingOf = (section: SceneElement, { marking }: Pick<Settings, 'marking'>): Marking | null => section.marking ?? marking

/** The highest classification that any of these are shown with, where they are now. */
export const highestOf = (scene: Scene, ids: readonly ElementId[], custom: readonly CustomMarking[] = []): Marking | null =>
  ids.reduce<Marking | null>((top, id) => {
    const section = [id, ...ancestorsOf(scene, id)].map((each) => scene.elements[each]!).find((e) => e.kind === 'section')
    const marking = section ? markingOf(section, scene.settings) : scene.settings.marking
    return marking && isHigher(marking, top, custom) ? marking : top
  }, null)

/** Every section that can have its own classification, hidden or not. */
export const markableSections = (scene: Scene): SceneElement[] =>
  scene.order.map((id) => scene.elements[id]!).filter((e) => e.kind === 'section' && !e.isMaster)

/** The sections that a drawing with this classification would mark too low. */
export const sectionsAbove = (scene: Scene, marking: Marking, custom: readonly CustomMarking[] = []): SceneElement[] =>
  markableSections(scene).filter((e) => e.marking && isHigher(e.marking, marking, custom))

/** The saved versions that would leave something higher than this inside the file. */
export const versionsAbove = (versions: readonly Version[], marking: Marking, custom: readonly CustomMarking[] = []): Version[] =>
  versions.filter(({ settings, elements }) => [settings.marking, ...elements.map((e) => e.marking)].some((m) => m && isHigher(m, marking, custom)))

/** The first classification that a change brings into a drawing, out of those that need attention. */
export function markingAdded(before: Scene, after: Scene, needsAttention: (marking: Marking) => boolean): Marking | null {
  // Shared drawings from before 0.3.10 can have elements without the property.
  const used = (scene: Scene) => [scene.settings.marking, ...Object.values(scene.elements).map((e) => e.marking)].filter((m) => !!m)
  const known = used(before)
  return used(after).find((m) => needsAttention(m) && !known.some((other) => isSameText(m, other))) ?? null
}

/** Whether a server takes it. The user's own order says nothing here, because everyone can choose theirs. */
export const isAccepted = (marking: Marking, accepted: readonly string[]) => accepted.includes(keyOf(marking.text))

/** Why a server wouldn't take a drawing, if any part of it has a classification that isn't on the list. */
export function refusalIn({ elements, settings }: Scene, accepted: readonly string[]): string | null {
  const refusal = (marking: Marking | null, place: string) =>
    !marking
      ? `${place} has no classification. Choose one first.`
      : isAccepted(marking, accepted)
        ? null
        : `${place} is marked ${marking.text}. This server only accepts ${accepted.join(' and ')}.`
  // Every element, not only sections, in case the file was made by something else than the app.
  const inElements = (all: readonly SceneElement[], place: (name: string) => string) =>
    all.reduce<string | null>((found, { marking, name }) => found ?? (marking && refusal(marking, place(name))), null)
  // A drawing that was lowered can still hold how it was before.
  const inVersions = () =>
    settings.versions.reduce<string | null>(
      (found, { name, settings, elements }) =>
        found ?? refusal(settings.marking, `The saved version “${name}”`) ?? inElements(elements, (element) => `“${element}” in the saved version “${name}”`),
      null
    )
  return refusal(settings.marking, 'This drawing') ?? inElements(Object.values(elements), (name) => `“${name}”`) ?? inVersions()
}
