import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import type { Scene } from '../scene/model'
import { parseElements, sceneFromElements } from '../scene/validate'

/** A .drva file is a zip archive holding the drawing as JSON, so everything stays in one file. */
const entryName = 'document.json'
const formatVersion = 1
/** Far beyond any real drawing. Stops a tiny malicious file from expanding to fill the memory. */
const maximumSize = 512 * 1024 * 1024

export class UnreadableFileError extends Error {}

export function encodeDrawing(scene: Scene): Uint8Array {
  const content = { format: 'duranva', version: formatVersion, elements: scene.order.map((id) => scene.elements[id]) }
  return zipSync({ [entryName]: strToU8(JSON.stringify(content)) })
}

export function decodeDrawing(data: Uint8Array): Scene {
  let content: unknown
  try {
    let total = 0
    const entries = unzipSync(data, {
      filter: ({ name, originalSize }) => {
        total += originalSize
        if (total > maximumSize) throw new UnreadableFileError('This file is too large to open.')
        return name === entryName
      }
    })
    content = JSON.parse(strFromU8(entries[entryName]!))
  } catch (error) {
    if (error instanceof UnreadableFileError) throw error
    throw new UnreadableFileError("This isn't a Duranva drawing, or the file is damaged.")
  }
  const { format, version, elements } = (content ?? {}) as Record<string, unknown>
  if (format !== 'duranva' || typeof version !== 'number') {
    throw new UnreadableFileError("This isn't a Duranva drawing, or the file is damaged.")
  }
  if (version > formatVersion) {
    throw new UnreadableFileError('This drawing was made with a newer version of Duranva. Update the app to open it.')
  }
  return sceneFromElements(parseElements(elements))
}
