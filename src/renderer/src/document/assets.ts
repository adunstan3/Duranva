/** Image files used by drawings, named by a fingerprint of their contents. They never change. */
export type AssetId = string

export interface Asset {
  readonly type: ImageType
  readonly bytes: Uint8Array<ArrayBuffer>
}

const imageTypes = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/svg+xml': 'svg'
} as const
type ImageType = keyof typeof imageTypes

export const isAssetId = (value: unknown): value is AssetId => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)

export const assetFileName = (id: AssetId, { type }: Asset) => `images/${id}.${imageTypes[type]}`

const assets = new Map<AssetId, Asset>()
const urls = new Map<AssetId, string>()

export const getAsset = (id: AssetId) => assets.get(id)

/** Goes by the contents, because names and types from outside can be wrong. */
export function detectType(bytes: Uint8Array): ImageType | null {
  const startsWith = (text: string, at = 0) => [...text].every((letter, i) => bytes[at + i] === letter.charCodeAt(0))
  if (startsWith('\x89PNG')) return 'image/png'
  if (startsWith('\xff\xd8\xff')) return 'image/jpeg'
  if (startsWith('GIF8')) return 'image/gif'
  if (startsWith('RIFF') && startsWith('WEBP', 8)) return 'image/webp'
  if (startsWith('BM')) return 'image/bmp'
  const beginning = new TextDecoder().decode(bytes.subarray(0, 4096)).trimStart()
  return beginning.startsWith('<') && /<svg[\s>]/i.test(beginning) ? 'image/svg+xml' : null
}

/** Adds an image from a drawing file. Returns false if it isn't an image. */
export function registerAsset(id: AssetId, bytes: Uint8Array): boolean {
  const type = detectType(bytes)
  if (type && !assets.has(id)) assets.set(id, { type, bytes: new Uint8Array(bytes) })
  return type !== null
}

export async function addAsset(bytes: Uint8Array<ArrayBuffer>): Promise<AssetId | null> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const id = [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return registerAsset(id, bytes) ? id : null
}

/** An address the page can show the image from. */
export function assetUrl(id: AssetId): string | undefined {
  const asset = assets.get(id)
  if (asset && !urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([asset.bytes], { type: asset.type })))
  return urls.get(id)
}
