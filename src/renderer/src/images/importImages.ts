import { addAsset, assetUrl } from '../document/assets'
import type { Editor } from '../editor/editor'
import type { Point } from '../scene/geometry'

/** Used for SVG files that don't say how big they are. */
const defaultSize = 300

async function sizeOf(url: string): Promise<{ width: number; height: number }> {
  const image = new Image()
  image.src = url
  await image.decode()
  return { width: image.naturalWidth || defaultSize, height: image.naturalHeight || defaultSize }
}

/** Adds image files to the drawing. Throws a message for the user if any couldn't be read. */
export async function importImages(editor: Editor, files: readonly File[], centre?: Point): Promise<void> {
  const failed: string[] = []
  const images = []
  for (const file of files) {
    try {
      const asset = await addAsset(new Uint8Array(await file.arrayBuffer()))
      if (!asset) throw new Error('Not an image')
      const size = await sizeOf(assetUrl(asset)!)
      // Windows calls every pasted picture this, so it says nothing useful.
      const name = file.name === 'image.png' ? '' : file.name.replace(/\.[^.]+$/, '')
      images.push({ asset, name, ...size })
    } catch {
      failed.push(file.name)
    }
  }
  editor.addImages(images, centre)
  if (failed.length > 0) {
    throw new Error(`Couldn't add ${failed.join(', ')}. Use PNG, JPEG, GIF, WebP, BMP or SVG images.`)
  }
}
