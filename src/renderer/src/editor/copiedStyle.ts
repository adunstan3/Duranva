import type { ElementPatch, ElementStyle, SceneElement } from '../scene/model'

const line = ['stroke', 'strokeWidth', 'strokeStyle', 'opacity'] as const
const letters = ['fontFamily', 'fontSize', 'textColor', 'bold', 'italic', 'underline', 'strikethrough', 'list', 'align'] as const
const ends = ['route', 'link', 'startHead', 'endHead'] as const

type StyleKey = keyof ElementStyle

/** The parts of a style that make sense for an element. */
function keysFor({ kind, equation }: SceneElement): StyleKey[] {
  if (equation) return ['fill', 'opacity']
  switch (kind) {
    case 'group':
      return []
    case 'arrow':
      return [...line, ...letters, ...ends]
    case 'image':
      return [...line, 'cornerRadius']
    case 'section':
      return [...line, 'fill']
    case 'coverage':
      return [...line, ...letters, 'fill', 'pattern']
    default:
      return [...line, ...letters, 'fill', 'cornerRadius', 'verticalAlign']
  }
}

/** Gives one element the look of another, as far as both have the same things to style. */
export function matchStyle(source: SceneElement, target: SceneElement): ElementPatch {
  const shared = new Set(keysFor(source))
  // A text box usually has no background, and its words are the only thing worth matching.
  const wordsOnly = (source.kind === 'text') !== (target.kind === 'text')
  const keys = keysFor(target).filter((key) => shared.has(key) && (!wordsOnly || (letters as readonly StyleKey[]).includes(key)))
  return Object.fromEntries(keys.map((key) => [key, source[key]]))
}
