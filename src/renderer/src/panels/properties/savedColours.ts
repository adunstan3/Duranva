import { useSyncExternalStore } from 'react'

export const isHex = (value: string) => /^#[0-9a-f]{6}$/i.test(value)

/** Colours the user has saved on this computer, shared by every drawing. */
const storageKey = 'saved-colours'
const listeners = new Set<() => void>()

function read(): readonly string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(value) ? value.filter((c): c is string => typeof c === 'string' && isHex(c)) : []
  } catch {
    return []
  }
}

let colours = read()

function write(next: readonly string[]): void {
  colours = next
  localStorage.setItem(storageKey, JSON.stringify(next))
  for (const listener of listeners) listener()
}

export function saveColour(hex: string): void {
  if (!colours.includes(hex.toUpperCase())) write([...colours, hex.toUpperCase()])
}

export function forgetColour(hex: string): void {
  write(colours.filter((colour) => colour !== hex))
}

export function useSavedColours(): readonly string[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => colours
  )
}
