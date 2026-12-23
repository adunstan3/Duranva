import { useSyncExternalStore } from 'react'
import { changePreferences, getPreferences } from '../editor/preferences'

/** Which step is showing, starting with the welcome. Null when the tutorial isn't open. */
let current: number | null = getPreferences().tutorialSeen ? null : 0
const listeners = new Set<() => void>()

export function goToStep(step: number | null): void {
  current = step
  for (const listener of listeners) listener()
}

/** Finished or skipped, so it doesn't open by itself again. */
export function endTutorial(): void {
  changePreferences({ tutorialSeen: true })
  goToStep(null)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useTutorialStep = () => useSyncExternalStore(subscribe, () => current)
