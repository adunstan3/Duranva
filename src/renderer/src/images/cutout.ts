import { addAsset, assetUrl, type AssetId } from '../document/assets'
import type { Point } from '../scene/model'

export interface Stroke {
  readonly brush: 'keep' | 'remove'
  /** In pixels of the picture. */
  readonly size: number
  readonly points: readonly Point[]
}

async function pictureOf(id: AssetId): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = assetUrl(id)!
  await image.decode()
  return image
}

/** A picture without its background, with brushes that bring parts back or remove more. */
export class Cutout {
  private constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly cut: HTMLImageElement,
    private readonly whole: CanvasPattern
  ) {}

  static async open(canvas: HTMLCanvasElement, asset: AssetId, uncut: AssetId): Promise<Cutout> {
    const [cut, whole] = await Promise.all([pictureOf(asset), pictureOf(uncut)])
    const [width, height] = [cut.naturalWidth || 300, cut.naturalHeight || 300]
    Object.assign(canvas, { width, height })
    // The picture may have been made smaller when its background was removed.
    const same = new OffscreenCanvas(width, height)
    same.getContext('2d')!.drawImage(whole, 0, 0, width, height)
    const context = canvas.getContext('2d')!
    const cutout = new Cutout(context, cut, context.createPattern(same, 'no-repeat')!)
    cutout.redraw([])
    return cutout
  }

  redraw(strokes: readonly Stroke[]): void {
    const { width, height } = this.context.canvas
    this.context.clearRect(0, 0, width, height)
    this.context.drawImage(this.cut, 0, 0, width, height)
    for (const stroke of strokes) this.paint(stroke)
  }

  /** Paints a stroke, or only its newest part. */
  paint({ brush, size, points }: Stroke, from = 0): void {
    const { context } = this
    context.save()
    context.globalCompositeOperation = brush === 'keep' ? 'source-over' : 'destination-out'
    context.strokeStyle = brush === 'keep' ? this.whole : '#000'
    context.lineWidth = size
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.beginPath()
    points.slice(from).forEach(({ x, y }, i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)))
    // A click without moving leaves a dot.
    if (points.length - from === 1) context.lineTo(points.at(-1)!.x, points.at(-1)!.y)
    context.stroke()
    context.restore()
  }

  async save(): Promise<AssetId> {
    const blob = await new Promise<Blob | null>((resolve) => this.context.canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error("The picture couldn't be saved.")
    return (await addAsset(new Uint8Array(await blob.arrayBuffer())))!
  }
}
