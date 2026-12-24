import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { assetUrl } from '../document/assets'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { Cutout, type Stroke } from '../images/cutout'
import type { SceneElement } from '../scene/model'
import { Dialog } from './Dialog'

const brushes = { keep: 'Keep', remove: 'Remove' } as const

/** Brings back parts of a picture that went with its background, or takes away what was left. */
export function CutoutDialog({ image }: { image: SceneElement }) {
  const { editor } = useEditor()
  const { session } = useSession()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [cutout, setCutout] = useState<Cutout | null>(null)
  /** Of the width to the height. */
  const [shape, setShape] = useState(1)
  const [brush, setBrush] = useState<Stroke['brush']>('keep')
  /** Across the picture, as a percentage of its longest side. */
  const [size, setSize] = useState(6)
  const [zoom, setZoom] = useState(1)
  const [strokes, setStrokes] = useState<readonly Stroke[]>([])
  const drawing = useRef<Stroke | null>(null)
  const [pointer, setPointer] = useState<{ x: number; y: number; across: number } | null>(null)
  const { asset, uncut, flipX, flipY } = image
  const close = () => editor.openDialog(null)

  useEffect(() => {
    let isOpen = true
    Cutout.open(canvas.current!, asset!, uncut!).then((opened) => {
      if (!isOpen) return
      setShape(canvas.current!.width / canvas.current!.height)
      setCutout(opened)
    }, session.report)
    return () => void (isOpen = false)
  }, [asset, uncut, session])

  /** Where the pointer is in the picture, which can be shown larger and mirrored. */
  const place = (event: PointerEvent) => {
    const { width, height } = canvas.current!
    const box = canvas.current!.getBoundingClientRect()
    const [across, down] = [(event.clientX - box.x) / box.width, (event.clientY - box.y) / box.height]
    return { x: (flipX ? 1 - across : across) * width, y: (flipY ? 1 - down : down) * height }
  }
  const brushSize = () => (Math.max(canvas.current!.width, canvas.current!.height) * size) / 100

  const start = (event: PointerEvent) => {
    if (!cutout || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drawing.current = { brush, size: brushSize(), points: [place(event)] }
    cutout.paint(drawing.current)
  }
  const move = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    setPointer({ x: event.clientX - box.x, y: event.clientY - box.y, across: (brushSize() / canvas.current!.width) * box.width })
    const stroke = drawing.current
    if (!cutout || !stroke) return
    drawing.current = { ...stroke, points: [...stroke.points, place(event)] }
    cutout.paint(drawing.current, stroke.points.length - 1)
  }
  const stop = () => {
    const stroke = drawing.current
    drawing.current = null
    if (stroke) setStrokes((all) => [...all, stroke])
  }
  const undo = () => {
    const left = strokes.slice(0, -1)
    cutout?.redraw(left)
    setStrokes(left)
  }
  const apply = async () => {
    try {
      const fixed = await cutout!.save()
      // It may have been deleted or changed by someone else in the meantime.
      if (editor.getState().scene.elements[image.id]?.asset === asset) editor.replaceImage(image.id, fixed, uncut)
      close()
    } catch (error) {
      session.report(error)
    }
  }

  const mirrored = flipX || flipY ? { transform: `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})` } : undefined
  return (
    <Dialog
      title="Fix cutout"
      onClose={close}
      wide
      footer={
        <>
          <button type="button" disabled={strokes.length === 0} onClick={undo}>
            Undo stroke
          </button>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={!cutout || strokes.length === 0} onClick={() => void apply()}>
            Done
          </button>
        </>
      }
    >
      <p>Paint over the picture. Keep brings back what shows faintly, and Remove takes more away.</p>
      <div className="cutout-tools">
        <div role="group" aria-label="Brush">
          {Object.entries(brushes).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={brush === value} onClick={() => setBrush(value as Stroke['brush'])}>
              {label}
            </button>
          ))}
        </div>
        <label>
          Brush size
          <input type="range" min={1} max={30} value={size} onChange={(event) => setSize(Number(event.target.value))} />
        </label>
        <label>
          Zoom
          <input type="range" min={1} max={8} step={0.5} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
        </label>
      </div>
      <div className="cutout" aria-busy={!cutout}>
        <div
          className="cutout-picture"
          style={{ width: `min(${zoom * 100}%, ${zoom * shape * 50}vh)` }}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={stop}
          onPointerCancel={stop}
          onPointerLeave={() => setPointer(null)}
        >
          <img src={assetUrl(uncut!)} alt="" draggable={false} style={mirrored} />
          <canvas ref={canvas} aria-label="Picture without its background" style={mirrored} />
          {pointer && <span className={`cutout-brush ${brush}`} style={{ left: pointer.x, top: pointer.y, width: pointer.across, height: pointer.across }} />}
        </div>
      </div>
    </Dialog>
  )
}
