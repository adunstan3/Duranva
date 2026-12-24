import { decodeDrawing, UnreadableFileError } from '../src/renderer/src/document/drva'
import { keyOf, refusalIn } from '../src/renderer/src/scene/marking'
import type { Scene } from '../src/renderer/src/scene/model'
import { Problem } from './problem'

/** Unpacked. Lower than in the app, because one person's drawing mustn't slow the server down for everyone. */
const maximumSize = 128 * 1024 * 1024

/**
 * Refuses what has a classification that isn't on the list, or none. The app checks this too, before
 * it sends anything, but it can be out of date or altered.
 */
export function checkMarkings(scene: Scene, accepted: readonly string[]): void {
  const refusal = refusalIn(scene, accepted)
  if (refusal) throw new Problem(422, refusal)
}

/** What a drawing can have: the list, and those out of `kept` that it already has. */
export function acceptedIn({ elements, settings }: Pick<Scene, 'elements' | 'settings'>, accepted: readonly string[], kept: readonly string[]): readonly string[] {
  const used = new Set([settings.marking, ...Object.values(elements).map(({ marking }) => marking)].map((marking) => keyOf(marking?.text ?? '')))
  return [...accepted, ...kept.filter((text) => used.has(text) && !accepted.includes(text))]
}

export const markingTextOf = ({ settings }: Pick<Scene, 'settings'>): string => keyOf(settings.marking?.text ?? '')

/** Unpacks an uploaded drawing. */
export function unpack(content: Uint8Array): { scene: Scene; pictures: Map<string, Uint8Array> } {
  const pictures = new Map<string, Uint8Array>()
  try {
    return { scene: decodeDrawing(content, { maximumSize, onPicture: (id, bytes) => pictures.set(id, bytes) }), pictures }
  } catch (error) {
    throw new Problem(422, error instanceof UnreadableFileError ? error.message : "This isn't a Duranva drawing, or the file is damaged.")
  }
}
