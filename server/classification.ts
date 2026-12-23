import { decodeDrawing, UnreadableFileError } from '../src/renderer/src/document/drva'
import { elementsInOrder, type SceneElement } from '../src/renderer/src/scene/model'
import type { Marking } from '../src/renderer/src/scene/settings'
import { Problem } from './problem'

/** Unpacked. Lower than in the app, because one person's drawing mustn't slow the server down for everyone. */
const maximumSize = 128 * 1024 * 1024

const keyOf = (marking: Marking) => marking.text.trim().toUpperCase()

/**
 * Reads a drawing and refuses it if any part has a classification that isn't on the list. The app's
 * own order can't be used here, because everyone can put their own classifications anywhere in it.
 * Returns the classification of the drawing.
 */
export function checkDrawing(content: Uint8Array, accepted: readonly string[]): string {
  const { settings, elements } = read(content)
  const refuse = (marking: Marking | null, place: string) => {
    if (!marking) throw new Problem(422, `${place} has no classification. Choose one first.`)
    if (!accepted.includes(keyOf(marking))) {
      throw new Problem(422, `${place} is marked ${marking.text}. This server only accepts ${accepted.join(' and ')}.`)
    }
  }
  const checkElements = (all: readonly SceneElement[], place: (name: string) => string) => {
    // Every element, not only sections, in case the file was made by something else than the app.
    for (const { marking, name } of all) if (marking) refuse(marking, place(name))
  }
  refuse(settings.marking, 'This drawing')
  checkElements(elements, (name) => `“${name}”`)
  // A drawing that was lowered can still hold how it was before.
  for (const version of settings.versions) {
    refuse(version.settings.marking, `The saved version “${version.name}”`)
    checkElements(version.elements, (name) => `“${name}” in the saved version “${version.name}”`)
  }
  return keyOf(settings.marking!)
}

function read(content: Uint8Array) {
  try {
    // Its pictures aren't kept in memory.
    const scene = decodeDrawing(content, { maximumSize, onPicture: () => {} })
    return { settings: scene.settings, elements: elementsInOrder(scene) }
  } catch (error) {
    throw new Problem(422, error instanceof UnreadableFileError ? error.message : "This isn't a Duranva drawing, or the file is damaged.")
  }
}
