import { unzipSync, zipSync } from 'fflate'
import { useSyncExternalStore } from 'react'
import { decodeDrawing, encodeDrawing } from '../document/drva'
import { createElement } from '../scene/defaults'
import { elementsInOrder, type ElementId, type Scene } from '../scene/model'
import { sceneFromElements } from '../scene/validate'
import { outermost, withDescendants } from '../scene/tree'

/** Something the user saved to use again. */
export interface OwnItem {
  readonly id: string
  readonly name: string
  readonly scene: Scene
  /** Templates start new drawings. Everything else is added to one. */
  readonly isTemplate: boolean
}

let items: readonly OwnItem[] = []
const listeners = new Set<() => void>()

function set(next: readonly OwnItem[]): void {
  items = next.toSorted((a, b) => a.name.localeCompare(b.name))
  for (const listener of listeners) listener()
}

function read(id: string, data: Uint8Array): OwnItem | null {
  try {
    const scene = decodeDrawing(data)
    const { template } = scene.settings
    const main = elementsInOrder(scene).findLast((e) => e.parent === null)
    return main ? { id, name: template ?? main.name, scene, isTemplate: template !== null } : null
  } catch {
    return null
  }
}

export async function loadOwnItems(): Promise<void> {
  const files = await window.duranva.listLibrary()
  set(files.map(({ id, data }) => read(id, data)).filter((item) => item !== null))
}

export function useOwnItems(): readonly OwnItem[] {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, getOwnItems)
}

export const getOwnItems = () => items
export const findOwnItem = (id: string) => items.find((item) => item.id === id)

/** Takes a copy of the selection as one named thing. */
export function itemFrom(scene: Scene, selection: readonly ElementId[], name: string): Scene {
  const tops = new Set(outermost(scene, selection))
  const elements = withDescendants(scene, selection)
    .map((id) => scene.elements[id]!)
    .map((e) => (tops.has(e.id) ? { ...e, parent: null } : e))
  if (tops.size === 1) {
    return sceneFromElements(elements.map((e) => (tops.has(e.id) ? { ...e, name } : e)))
  }
  const group = createElement('group', { x: 0, y: 0, width: 0, height: 0 }, name)
  return sceneFromElements([...elements.map((e) => (tops.has(e.id) ? { ...e, parent: group.id } : e)), group])
}

export async function saveOwnItem(scene: Scene): Promise<void> {
  const id = crypto.randomUUID()
  const data = encodeDrawing(scene)
  await window.duranva.saveLibraryItem({ id, data })
  const item = read(id, data)
  if (item) set([...items, item])
}

export async function removeOwnItem(id: string): Promise<void> {
  await window.duranva.removeLibraryItem(id)
  set(items.filter((item) => item.id !== id))
}

const maximumPack = 512 * 1024 * 1024

/** Puts every item in one file, to share with others. */
export async function packOwnItems(): Promise<Uint8Array> {
  const files = await window.duranva.listLibrary()
  return zipSync(Object.fromEntries(files.map(({ id, data }) => [`${id}.drva`, [data, { level: 0 }] as const])))
}

/** Adds the items in a pack. Ones that are here already are replaced. Returns how many there were. */
export async function addPack(data: Uint8Array): Promise<number> {
  let total = 0
  const files = unzipSync(data, {
    filter: ({ name, originalSize }) => {
      total += originalSize
      if (total > maximumPack) throw new Error('This pack is too large.')
      return /^[0-9a-f-]{36}\.drva$/.test(name)
    }
  })
  let count = 0
  for (const [name, bytes] of Object.entries(files)) {
    const id = name.slice(0, 36)
    if (!read(id, bytes)) continue
    await window.duranva.saveLibraryItem({ id, data: bytes })
    count++
  }
  if (count === 0) throw new Error("There's nothing in this file that Duranva can use.")
  await loadOwnItems()
  return count
}
