import { createContext, useContext } from 'react'
import type { DrawingInfo, FolderInfo } from '../../../../shared/sharing'
import { isHigher, isSensitive, type CustomMarking } from '../../scene/marking'

export interface Action {
  readonly label: string
  readonly title?: string
  readonly run: () => void
  /** Does it to several at once. The same function for everything that can go together. */
  readonly runAll?: (items: readonly FileItem[]) => void
}

/** A row in the file browser. */
export interface FileItem {
  /** Unlike an ID, never the same for a drawing and something else. */
  readonly key: string
  readonly name: string
  /** Not there for what was deleted. */
  readonly open?: () => void
  /** What it is, if it's on the server. */
  readonly shared?: Shared
  /** Of a file on this computer. */
  readonly path?: string
  /** The ID of a draft. */
  readonly draft?: string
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
  readonly selected: readonly string[]
  readonly renaming: string | null
  /** Alone, or with Ctrl to add it or take it out, or with Shift everything from the last one to this. */
  select(key: string, keys?: { readonly ctrlKey: boolean; readonly shiftKey: boolean }): void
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
/** A click on a heading sorts by it, a second one the other way around, and a third one goes back to the own order. */
export type Column = 'name' | 'owner' | 'marking' | 'changed'
export interface Order {
  readonly column: Column
  readonly isReversed: boolean
}
export const nextOrder = (order: Order | null, column: Column): Order | null =>
  order?.column !== column ? { column, isReversed: false } : order.isReversed ? null : { column, isReversed: true }

const me = 'me'
/** Who owns it, in a few words. */
export const ownerOf = ({ role, owners }: Pick<DrawingInfo, 'role' | 'owners'>): string =>
  role === 'owner' ? me : owners.length > 1 ? `${owners[0]} + ${owners.length - 1}` : (owners[0] ?? '')

/** What a row can be sorted by. */
export interface Sortable {
  readonly name: string
  readonly owner: string | null
  readonly marking: string | null
  readonly changed: number | string | null
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true })
const asMarking = (text: string) => ({ text, colour: '' })

/** By name from A, by owner with one's own first, by classification from the highest, or by date from the latest. What has none stays at the end. */
export function sortBy<T>(items: readonly T[], { column, isReversed }: Order, of: (item: T) => Sortable, custom: readonly CustomMarking[] = []): T[] {
  const compare = (a: Sortable, b: Sortable): number => {
    if (column === 'name') return byName(a, b)
    if (column === 'owner') return Number(b.owner === me) - Number(a.owner === me) || a.owner!.localeCompare(b.owner!)
    if (column === 'changed') return new Date(b.changed!).getTime() - new Date(a.changed!).getTime()
    const [first, second] = [asMarking(a.marking!), asMarking(b.marking!)]
    return isHigher(first, second, custom) ? -1 : isHigher(second, first, custom) ? 1 : 0
  }
  return items
    .map((item) => ({ item, by: of(item) }))
    .sort(({ by: a }, { by: b }) => {
      const [hasA, hasB] = [a[column] !== null, b[column] !== null]
      if (!hasA || !hasB) return Number(hasB) - Number(hasA)
      return compare(a, b) * (isReversed ? -1 : 1) || byName(a, b)
    })
    .map(({ item }) => item)
}

export const sortableDrawing = (drawing: DrawingInfo): Sortable => ({ name: drawing.name, owner: ownerOf(drawing), marking: drawing.marking || null, changed: drawing.changedAt })

/** In the person's own order. They come with the latest change first, and what has no place yet goes on top, so that it's noticed. */
export const inOwnOrder = (drawings: readonly DrawingInfo[]): DrawingInfo[] => drawings.toSorted((a, b) => (a.place ?? 0) - (b.place ?? 0))
/** Folders go by name, and new ones to the end, until someone gives them an order. */
export const foldersInOwnOrder = (folders: readonly FolderInfo[]): FolderInfo[] => folders.toSorted(byName).sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity) || 0)

/** The same IDs with some of them beside another one, also if they weren't there before. */
export function placedBeside(ids: readonly string[], moved: readonly string[], target: string, side: 'above' | 'below'): string[] {
  const others = ids.filter((id) => !moved.includes(id))
  others.splice(others.indexOf(target) + (side === 'below' ? 1 : 0), 0, ...moved)
  return others
}

/** What's selected after a click on one of these, which are in the order of the screen. */
export function selectionAfter(all: readonly string[], selected: readonly string[], anchor: string | null, key: string, { ctrlKey, shiftKey }: { readonly ctrlKey: boolean; readonly shiftKey: boolean }): string[] {
  const [from, to] = [anchor === null ? -1 : all.indexOf(anchor), all.indexOf(key)]
  if (shiftKey && from >= 0 && to >= 0) {
    const range = all.slice(Math.min(from, to), Math.max(from, to) + 1)
    return ctrlKey ? [...new Set([...selected, ...range])] : range
  }
  if (ctrlKey) return selected.includes(key) ? selected.filter((each) => each !== key) : [...selected, key]
  return [key]
}

/** What can be done with all of these at once. */
export const commonActions = (items: readonly FileItem[]): Action[] =>
  (items[0]?.actions ?? [])
    .filter(({ runAll }) => runAll && items.every(({ actions }) => actions.some((action) => action.runAll === runAll)))
    .map((action) => ({ ...action, run: () => action.runAll!(items) }))

const folderAround = ({ kind, info }: Shared) => (kind === 'drawing' ? info.folder : info.parent)
/** Without what's in a folder that is among them, because that goes along. */
export const outermost = (some: readonly Shared[], folders: readonly FolderInfo[]): Shared[] =>
  some.filter((each) => !foldersAround(folders, folderAround(each)).some(({ id }) => some.some(({ info }) => info.id === id)))
/** In an order in which folders are empty by the time that they're deleted. */
export const innermostFirst = (some: readonly Shared[], folders: readonly FolderInfo[]): Shared[] => {
  const depth = (each: Shared) => (each.kind === 'drawing' ? Infinity : foldersAround(folders, each.info.id).length)
  return some.toSorted((a, b) => (depth(a) === depth(b) ? 0 : depth(b) - depth(a)))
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

/** The drawings in a folder and in the folders inside it. */
const allInside = (folder: string, folders: readonly FolderInfo[], drawings: readonly DrawingInfo[]) =>
  drawings.filter((drawing) => foldersAround(folders, drawing.folder).some(({ id }) => id === folder))

/** The highest one. Null if there are none. */
export const highestText = (markings: readonly string[], custom: readonly CustomMarking[]): string | null =>
  markings.reduce<string | null>((top, marking) => (marking && isHigher(asMarking(marking), top === null ? null : asMarking(top), custom) ? marking : top), null)

/** The highest classification in a folder, however deep. Null if there are no drawings. */
export const markingInside = (folder: string, folders: readonly FolderInfo[], drawings: readonly DrawingInfo[], custom: readonly CustomMarking[]): string | null =>
  highestText(allInside(folder, folders, drawings).map(({ marking }) => marking), custom)

/** When something in a folder was last changed. */
export const changedInside = (folder: string, folders: readonly FolderInfo[], drawings: readonly DrawingInfo[]): number | null =>
  allInside(folder, folders, drawings).reduce<number | null>((latest, { changedAt }) => Math.max(latest ?? 0, new Date(changedAt).getTime()), null)

/** Where something is, from the outside in. */
export const pathOf = (folders: readonly FolderInfo[], id: string | null) => foldersAround(folders, id).reverse().map(({ name }) => name).join(' / ')
