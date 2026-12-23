import type { Scene, SceneElement } from './model'
import type { Marking, Settings } from './settings'

/** From lowest to highest. A marking such as SECRET//NOFORN counts by how it starts. */
const levels = [/^UNCLASSIFIED\b/, null, /^CUI\b/, /^CONFIDENTIAL\b/, /^SECRET\b/, /^TOP SECRET\b/] as const
/** Something else, such as COMPANY PROPRIETARY: more than unclassified, but less than anything official. */
const otherLevel = levels.indexOf(null)

function levelOf({ text }: Marking): number {
  const found = levels.findIndex((level) => level?.test(text.trim().toUpperCase()))
  return found < 0 ? otherLevel : found
}

export const isSameMarking = (a: Marking | null, b: Marking | null) => a?.text === b?.text && a?.colour === b?.colour

/** At the same level, a marking that adds something to the other is the higher one. */
export function isHigher(marking: Marking, other: Marking | null): boolean {
  if (!other) return true
  const [level, otherOne] = [levelOf(marking), levelOf(other)]
  if (level !== otherOne) return level > otherOne
  const [text, start] = [marking.text.trim().toUpperCase(), other.text.trim().toUpperCase()]
  return text !== start && text.startsWith(start)
}

/** What a section shows: its own classification, or else that of the drawing. */
export const markingOf = (section: SceneElement, { marking }: Pick<Settings, 'marking'>): Marking | null => section.marking ?? marking

/** Every section that can have its own classification, hidden or not. */
export const markableSections = (scene: Scene): SceneElement[] =>
  scene.order.map((id) => scene.elements[id]!).filter((e) => e.kind === 'section' && !e.isMaster)

/** The sections that a drawing with this classification would mark too low. */
export const sectionsAbove = (scene: Scene, marking: Marking): SceneElement[] =>
  markableSections(scene).filter((e) => e.marking && isHigher(e.marking, marking))
