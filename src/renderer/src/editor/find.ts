import type { ElementPatch, SceneElement } from '../scene/model'

export interface FindOptions {
  readonly matchCase: boolean
  readonly wholeWords?: boolean
}

const pattern = (query: string, { matchCase, wholeWords }: FindOptions) => {
  const escaped = query.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
  return new RegExp(wholeWords ? `(?<![\\p{L}\\p{M}\\p{N}])${escaped}(?![\\p{L}\\p{M}\\p{N}])` : escaped, matchCase ? 'gu' : 'giu')
}

/** The words that an element shows or keeps: its text, its cells, its details and, for sections, its title. */
export const textsOf = ({ kind, name, text, data, cells }: SceneElement) => [
  text,
  ...cells.flat(),
  ...data.map((field) => field.value),
  ...(kind === 'section' ? [name] : [])
]

export function countMatches(element: SceneElement, query: string, options: FindOptions): number {
  if (!query) return 0
  const wanted = pattern(query, options)
  return textsOf(element).reduce((total, text) => total + [...text.matchAll(wanted)].length, 0)
}

/** What changes when every match in an element is replaced. */
export function replaceMatches(element: SceneElement, query: string, replacement: string, options: FindOptions): ElementPatch {
  const wanted = pattern(query, options)
  // A function, so that characters like $ in the replacement are taken as they are.
  const swap = (text: string) => text.replace(wanted, () => replacement)
  return {
    ...(element.text && { text: swap(element.text) }),
    ...(element.data.length > 0 && { data: element.data.map((field) => ({ ...field, value: swap(field.value) })) }),
    ...(element.cells.length > 0 && { cells: element.cells.map((row) => row.map(swap)) }),
    // A title can't be empty.
    ...(element.kind === 'section' && { name: swap(element.name).trim() || element.name })
  }
}
