import { useSyncExternalStore } from 'react'

/** How this person likes their workspace. Kept on their computer, not in the drawing. */
interface Preferences {
  readonly rulers: boolean
}

const key = 'duranva.preferences'
const defaults: Preferences = { rulers: true }

function load(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>
    return { rulers: typeof saved.rulers === 'boolean' ? saved.rulers : defaults.rulers }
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

export function usePreferences(): Preferences {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, getPreferences)
}
