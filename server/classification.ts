import { decodeDrawing, UnreadableFileError } from '../src/renderer/src/document/drva'
import { refusalIn } from '../src/renderer/src/scene/marking'
import type { Scene } from '../src/renderer/src/scene/model'
import { Problem } from './problem'

/** Unpacked. Lower than in the app, because one person's drawing mustn't slow the server down for everyone. */
const maximumSize = 128 * 1024 * 1024

/**
 * Refuses a drawing if any part has a classification that isn't on the list. The app checks this
 * too, before it sends anything, but it can be out of date or altered. Returns the classification.
 */
export function checkDrawing(content: Uint8Array, accepted: readonly string[]): string {
  const scene = read(content)
  const refusal = refusalIn(scene, accepted)
  if (refusal) throw new Problem(422, refusal)
  return scene.settings.marking!.text.trim().toUpperCase()
}

function read(content: Uint8Array): Scene {
  try {
    // Its pictures aren't kept in memory.
    return decodeDrawing(content, { maximumSize, onPicture: () => {} })
  } catch (error) {
    throw new Problem(422, error instanceof UnreadableFileError ? error.message : "This isn't a Duranva drawing, or the file is damaged.")
  }
}
