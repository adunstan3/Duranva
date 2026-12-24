import { strFromU8, strToU8, unzipSync, zipSync, type Unzipped, type Zippable } from 'fflate'
import { elementsInOrder, picturesFor, type Scene } from '../scene/model'
import { parseSettings } from '../scene/settings'
import { parseVersions } from '../scene/versions'
import { parseElements, sceneFromElements } from '../scene/validate'
import { assetFileName, getAsset, registerAsset, type Asset } from './assets'

/** A .drva file is a zip archive holding the drawing as JSON and its pictures, so everything stays in one file. */
const entryName = 'document.json'
const imageName = /^images\/([0-9a-f]{64})\.[a-z]+$/
const formatVersion = 1
/** Far beyond any real drawing. Stops a tiny malicious file from expanding to fill the memory. */
const largestDrawing = 512 * 1024 * 1024

export class UnreadableFileError extends Error {}

export function encodeDrawing(scene: Scene, pictureOf: (id: string) => Asset | undefined = getAsset): Uint8Array {
  const content = { format: 'duranva', version: formatVersion, settings: scene.settings, elements: elementsInOrder(scene) }
  const files: Zippable = { [entryName]: strToU8(JSON.stringify(content)) }
  const everything = [...content.elements, ...scene.settings.versions.flatMap((version) => version.elements)]
  for (const id of new Set(everything.flatMap(picturesFor))) {
    const asset = pictureOf(id)
    // Pictures are compressed already.
    if (asset) files[assetFileName(id, asset)] = [asset.bytes, { level: 0 }]
  }
  return zipSync(files)
}

interface DecodeOptions {
  /** What to do with each picture. The app keeps them to show. */
  readonly onPicture?: (id: string, bytes: Uint8Array) => void
  readonly maximumSize?: number
}

export function decodeDrawing(data: Uint8Array, { onPicture = registerAsset, maximumSize = largestDrawing }: DecodeOptions = {}): Scene {
  let content: unknown
  let entries: Unzipped
  try {
    let total = 0
    entries = unzipSync(data, {
      filter: ({ name, originalSize }) => {
        total += originalSize
        if (total > maximumSize) throw new UnreadableFileError('This file is too large to open.')
        return name === entryName || imageName.test(name)
      }
    })
    content = JSON.parse(strFromU8(entries[entryName]!))
  } catch (error) {
    if (error instanceof UnreadableFileError) throw error
    throw new UnreadableFileError("This isn't a Duranva drawing, or the file is damaged.")
  }
  const { format, version, settings, elements } = (content ?? {}) as Record<string, unknown>
  if (format !== 'duranva' || typeof version !== 'number') {
    throw new UnreadableFileError("This isn't a Duranva drawing, or the file is damaged.")
  }
  if (version > formatVersion) {
    throw new UnreadableFileError('This drawing was made with a newer version of Duranva. Update the app to open it.')
  }
  for (const [name, bytes] of Object.entries(entries)) {
    const id = imageName.exec(name)?.[1]
    if (id) onPicture(id, bytes)
  }
  return sceneFromElements(parseElements(elements, settings), { ...parseSettings(settings), versions: parseVersions((settings as { versions?: unknown } | undefined)?.versions) })
}
