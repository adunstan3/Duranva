import type { ElementPatch, SceneElement } from '../scene/model'

export interface FindOptions {
  readonly matchCase: boolean
  readonly wholeWords?: boolean
}

const pattern = (query: string, { matchCase, wholeWords }: FindOptions) => {
  const escaped = query.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
  return new RegExp(wholeWords ? `(?<![\\p{L}\\p{M}\\p{N}])${escaped}(?![\\p{L}\\p{M}\\p{N}])` : escaped, matchCase ? 'gu' : 'giu')
}

/** The words that an element shows or keeps: its text, its cells and, for sections, its title. */
export const textsOf = ({ kind, name, text, cells }: SceneElement) => [
  text,
  ...cells.flat(),
  ...(kind === 'section' ? [name] : [])
]

export interface TextRange {
  readonly start: number
  readonly end: number
}

export const rangesIn = (text: string, query: string, options: FindOptions): TextRange[] =>
  query ? [...text.matchAll(pattern(query, options))].map((match) => ({ start: match.index, end: match.index + match[0].length })) : []

export function countMatches(element: SceneElement, query: string, options: FindOptions): number {
  return textsOf(element).reduce((total, text) => total + rangesIn(text, query, options).length, 0)
}

/** What changes when every match in an element is replaced, or `only` the one with that number. */
export function replaceMatches(element: SceneElement, query: string, replacement: string, options: FindOptions, only?: number): ElementPatch {
  const wanted = pattern(query, options)
  // A function, so that characters like $ in the replacement are taken as they are.
  let index = 0
  const swap = (text: string) => text.replace(wanted, (found) => (only === undefined || only === index++ ? replacement : found))
  return {
    ...(element.text && { text: swap(element.text) }),
    ...(element.cells.length > 0 && { cells: element.cells.map((row) => row.map(swap)) }),
    // A title can't be empty.
    ...(element.kind === 'section' && { name: swap(element.name).trim() || element.name })
  }
}
