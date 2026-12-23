import { useSyncExternalStore } from 'react'
import { parseCustomMarkings, type CustomMarking } from '../scene/marking'
import { maximumSides, minimumSides } from '../scene/outline'

export interface Pen {
  readonly stroke: string
  readonly strokeWidth: number
}

/** Commands that had another name before, so that their keys stay as the user set them. */
const renamed: Record<string, string> = {
  Present: 'Presentation mode',
  'Show or hide the overview map': 'Show or hide the minimap',
  'Dark mode': 'Switch between light and dark mode',
  'Light mode': 'Switch between light and dark mode'
}

/** How this person likes their workspace. Kept on their computer, not in the drawing. */
export interface Preferences {
  readonly showRulers: boolean
  /** The minimap. */
  readonly map: boolean
  readonly dark: boolean
  /** How tall the layer sets are, once the user has dragged their edge. */
  readonly layerSetsHeight: number | null
  /** Whether the tutorial was finished or skipped, so that it doesn't open by itself. */
  readonly tutorialSeen: boolean
  /** Changed keyboard shortcuts, by the name of the command. Empty for none. */
  readonly shortcuts: Readonly<Record<string, string>>
  /** The user's own dictionary. */
  readonly words: readonly string[]
  /** Library items, by their ID. */
  readonly favourites: readonly string[]
  /** Classifications of the user's own, from lowest to highest. */
  readonly classifications: readonly CustomMarking[]
  /** For the next polygon. */
  readonly sides: number
  readonly pen: Pen
  readonly highlighter: Pen
}

const key = 'duranva.preferences'
const defaults: Preferences = {
  showRulers: false,
  map: false,
  dark: false,
  layerSetsHeight: null,
  tutorialSeen: false,
  shortcuts: {},
  words: [],
  favourites: [],
  classifications: [],
  sides: 6,
  pen: { stroke: '#D32F2F', strokeWidth: 4 },
  highlighter: { stroke: '#FBC02D', strokeWidth: 24 }
}

const isPen = (value: unknown): value is Pen => {
  const { stroke, strokeWidth } = (value ?? {}) as Partial<Pen>
  return /^#[\dA-F]{6}$/i.test(String(stroke)) && typeof strokeWidth === 'number' && strokeWidth > 0 && strokeWidth <= 100
}

function load(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>
    return {
      showRulers: saved.showRulers === true,
      map: saved.map === true,
      dark: saved.dark === true,
      layerSetsHeight: typeof saved.layerSetsHeight === 'number' && saved.layerSetsHeight > 0 ? saved.layerSetsHeight : null,
      tutorialSeen: saved.tutorialSeen === true,
      shortcuts: Object.fromEntries(
        Object.entries(saved.shortcuts ?? {})
          .filter((entry) => typeof entry[1] === 'string')
          // Names used to end in dots when they opened something.
          .map(([name, keys]) => [renamed[name] ?? name.replace(/…$/, ''), keys])
      ),
      words: Array.isArray(saved.words) ? saved.words.filter((word) => typeof word === 'string') : [],
      favourites: Array.isArray(saved.favourites) ? saved.favourites.filter((id) => typeof id === 'string') : [],
      classifications: parseCustomMarkings(saved.classifications),
      sides: typeof saved.sides === 'number' && Number.isInteger(saved.sides) && saved.sides >= minimumSides && saved.sides <= maximumSides ? saved.sides : defaults.sides,
      pen: isPen(saved.pen) ? saved.pen : defaults.pen,
      highlighter: isPen(saved.highlighter) ? saved.highlighter : defaults.highlighter
    }
  } catch {
    return defaults
  }
}

let current = load()
const listeners = new Set<() => void>()

export function changePreferences(changes: Partial<Preferences>): void {
  current = { ...current, ...changes }
  localStorage.setItem(key, JSON.stringify(current))
  for (const listener of listeners) listener()
}

export const getPreferences = () => current

export function onPreferencesChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(onPreferencesChanged, getPreferences)
}
