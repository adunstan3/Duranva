import { maskSize } from '../../../shared/mask'
import { addAsset, assetUrl, getAsset, type AssetId } from '../document/assets'

/** Larger pictures are made smaller, to keep files a sensible size. */
const longestSide = 4096
/** Vector pictures have no pixels of their own, so they get plenty. */
const vectorSide = 2048

function surface(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}

/**
 * Fades between background and subject over a shorter distance, for a cleaner edge. The model is
 * often half sure about parts inside the subject, so those are kept.
 */
const sharpen = (value: number) => {
  const t = Math.min(1, Math.max(0, (value / 255 - 0.2) / 0.25))
  return t * t * (3 - 2 * t) * 255
}

/** Makes a copy of an image with only its subject. Throws a message for the user if there isn't one. */
export async function removeBackground(id: AssetId): Promise<AssetId> {
  const image = new Image()
  image.src = assetUrl(id)!
  await image.decode()
  const [naturalWidth, naturalHeight] = [image.naturalWidth || 300, image.naturalHeight || 300]
  const longest = Math.max(naturalWidth, naturalHeight)
  const scale = getAsset(id)!.type === 'image/svg+xml' ? vectorSide / longest : Math.min(1, longestSide / longest)
  const [width, height] = [naturalWidth, naturalHeight].map((side) => Math.max(1, Math.round(side * scale))) as [number, number]

  const small = surface(maskSize, maskSize)
  small.context.fillStyle = '#fff'
  small.context.fillRect(0, 0, maskSize, maskSize)
  small.context.drawImage(image, 0, 0, maskSize, maskSize)
  const { data } = small.context.getImageData(0, 0, maskSize, maskSize)
  const mask = await window.duranva.findSubject(new Uint8Array(data))
  if (mask.filter((value) => value > 127).length < mask.length / 500) throw new Error("There's no clear subject in this image, so nothing was removed.")

  const pixels = new ImageData(maskSize, maskSize)
  mask.forEach((value, i) => (pixels.data[i * 4 + 3] = value))
  small.context.putImageData(pixels, 0, 0)

  // Sharpened after enlarging, so that the edge stays smooth.
  const large = surface(width, height)
  // The model answers in steps, which the blur smooths over.
  large.context.filter = `blur(${Math.max(width, height) / maskSize}px)`
  large.context.drawImage(small.canvas, 0, 0, width, height)
  large.context.filter = 'none'
  const edges = large.context.getImageData(0, 0, width, height)
  for (let i = 3; i < edges.data.length; i += 4) edges.data[i] = sharpen(edges.data[i]!)
  large.context.putImageData(edges, 0, 0)
  // Keeps the picture only where the subject is.
  large.context.globalCompositeOperation = 'source-in'
  large.context.drawImage(image, 0, 0, width, height)
  const blob = await large.canvas.convertToBlob({ type: 'image/png' })
  return (await addAsset(new Uint8Array(await blob.arrayBuffer())))!
}
