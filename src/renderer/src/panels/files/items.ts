import { createContext, useContext } from 'react'
import type { DrawingInfo, FolderInfo } from '../../../../shared/sharing'
import { isHigher, isSensitive, type CustomMarking } from '../../scene/marking'

export interface Action {
  readonly label: string
  readonly title?: string
  readonly run: () => void
}

/** A row in the file browser. */
export interface FileItem {
  /** Unlike an ID, never the same for a drawing and something else. */
  readonly key: string
  readonly name: string
  readonly open: () => void
  /** Everything else that can be done with it. */
  readonly actions: readonly Action[]
  /** Not there if this person can't. */
  readonly rename?: (name: string) => void
}

export type Shared = { readonly kind: 'drawing'; readonly info: DrawingInfo } | { readonly kind: 'folder'; readonly info: FolderInfo }
export const keyOfDrawing = (id: string) => `drawing ${id}`
export const keyOfFolder = (id: string) => `folder ${id}`

/** What all rows share. */
export interface Files {
  readonly selected: string | null
  readonly renaming: string | null
  select(key: string | null): void
  startRenaming(key: string | null): void
  openMenu(item: FileItem, position: { x: number; y: number }): void
}
export const FilesContext = createContext<Files | null>(null)
export const useFiles = () => useContext(FilesContext)!

/** A day is enough here, and this year goes without saying. */
export function formatDay(time: number | string): string {
  const date = new Date(time)
  const isThisYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(isThisYear ? {} : { year: 'numeric' }) })
}
export const formatMoment = (time: number | string) => new Date(time).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' })

export const isAboveCui = (marking: string | null) => marking !== null && isSensitive({ text: marking, colour: '' })
export const orders = { mine: 'My order', latest: 'Last changed first', name: 'By name' } as const
export type Order = keyof typeof orders

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true })

/** They come with the latest change first. What nobody has given a place yet goes on top, so that it's noticed. */
export function sortDrawings(drawings: readonly DrawingInfo[], order: Order): DrawingInfo[] {
  if (order === 'name') return drawings.toSorted(byName)
  return order === 'latest' ? [...drawings] : drawings.toSorted((a, b) => (a.place ?? 0) - (b.place ?? 0))
}

/** Folders go by name, and new ones to the end, unless someone gave them an order. */
export function sortFolders(folders: readonly FolderInfo[], order: Order): FolderInfo[] {
  const sorted = folders.toSorted(byName)
  return order === 'mine' ? sorted.sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity) || 0) : sorted
}

/** The same IDs with one of them beside another, also if it wasn't there before. */
export function placedBeside(ids: readonly string[], moved: string, target: string, side: 'above' | 'below'): string[] {
  const others = ids.filter((id) => id !== moved)
  others.splice(others.indexOf(target) + (side === 'below' ? 1 : 0), 0, moved)
  return others
}

/** A folder and everything around it, from the inside out. */
export function foldersAround(folders: readonly FolderInfo[], id: string | null): FolderInfo[] {
  const found: FolderInfo[] = []
  for (let next = folders.find((folder) => folder.id === id); next && !found.includes(next); ) {
    found.push(next)
    const { parent } = next
    next = folders.find((folder) => folder.id === parent)
  }
  return found
}

/** The highest classification of the drawings in a folder and in the folders inside it. Null if there are none. */
export function markingInside(folder: string, folders: readonly FolderInfo[], drawings: readonly DrawingInfo[], custom: readonly CustomMarking[]): string | null {
  const inside = drawings.filter((drawing) => drawing.marking && foldersAround(folders, drawing.folder).some(({ id }) => id === folder))
  const asMarking = (text: string) => ({ text, colour: '' })
  return inside.reduce<string | null>((top, { marking }) => (isHigher(asMarking(marking), top === null ? null : asMarking(top), custom) ? marking : top), null)
}

/** Where something is, from the outside in. */
export const pathOf = (folders: readonly FolderInfo[], id: string | null) => foldersAround(folders, id).reverse().map(({ name }) => name).join(' / ')
