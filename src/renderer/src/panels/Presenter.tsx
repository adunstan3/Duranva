import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { MarkingBands } from '../canvas/MarkingBands'
import { ShapeView } from '../canvas/ShapeView'
import { useEditor } from '../editor/useEditor'
import { pagesIn } from '../scene/masters'
import { pageTargets, pictureTarget } from '../export/targets'
import { ancestorsOf } from '../scene/tree'

const controlsTime = 2500

/** Shows pages one at a time, filling the screen. Without any pages, it shows the whole canvas. */
export function Presenter() {
  const { editor, state } = useEditor()
  const { scene, selection } = state
  const slides = useMemo(() => {
    const pages = pageTargets(scene)
    const picture = pages.length === 0 && pictureTarget(scene, 'Drawing')
    return picture ? [picture] : pages
  }, [scene])
  const [index, setIndex] = useState(() => {
    // Starts from the page that's selected, or that holds the selection.
    const chosen = selection.flatMap((id) => [id, ...ancestorsOf(scene, id)])
    return Math.max(0, pagesIn(scene).findIndex((page) => chosen.includes(page.id)))
  })
  const [lastMove, setLastMove] = useState(0)
  const [showControls, setShowControls] = useState(true)
  const close = useCallback(() => editor.openDialog(null), [editor])
  const last = slides.length - 1
  const go = useCallback((to: (index: number) => number) => setIndex((i) => Math.min(last, Math.max(0, to(i)))), [last])

  useEffect(() => {
    void window.duranva.setFullScreen(true)
    return () => void window.duranva.setFullScreen(false)
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => setShowControls(false), controlsTime)
    return () => clearTimeout(timer)
  }, [lastMove])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const actions: Record<string, () => void> = {
        ArrowRight: () => go((i) => i + 1),
        ArrowDown: () => go((i) => i + 1),
        PageDown: () => go((i) => i + 1),
        ' ': () => go((i) => i + 1),
        Enter: () => go((i) => i + 1),
        ArrowLeft: () => go((i) => i - 1),
        ArrowUp: () => go((i) => i - 1),
        PageUp: () => go((i) => i - 1),
        Backspace: () => go((i) => i - 1),
        Home: () => go(() => 0),
        End: () => go(() => last),
        Escape: close,
        F5: close
      }
      event.stopPropagation()
      event.preventDefault()
      actions[event.key]?.()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [close, go, last])

  const slide = slides[index]
  const { x, y, width, height } = slide?.bounds ?? { x: 0, y: 0, width: 16, height: 9 }
  const onMouseMove = () => {
    setShowControls(true)
    setLastMove(Date.now())
  }
  const press = (action: () => void) => (event: MouseEvent) => {
    event.stopPropagation()
    action()
  }

  return (
    <div
      className={showControls ? 'presenter' : 'presenter quiet'}
      role="dialog"
      aria-label="Presentation"
      onMouseMove={onMouseMove}
      onClick={() => go((i) => i + 1)}
      onContextMenu={press(() => go((i) => i - 1))}
    >
      {slide ? (
        <svg viewBox={`${x} ${y} ${width} ${height}`}>
          <clipPath id="slide-edge">
            <rect {...slide.bounds} />
          </clipPath>
          <g clipPath="url(#slide-edge)">
            <rect {...slide.bounds} fill="#FFFFFF" />
            {slide.elements.map((element) => (
              <ShapeView key={element.id} element={element} scale={slide.scale} />
            ))}
            {slide.marking && <MarkingBands marking={slide.marking} area={slide.bounds} />}
          </g>
        </svg>
      ) : (
        <p>There&apos;s nothing to present yet.</p>
      )}
      <div className="presenter-controls">
        <button type="button" aria-label="Previous" disabled={index === 0} onClick={press(() => go((i) => i - 1))}>
          ‹
        </button>
        <span>
          {slides.length === 0 ? 0 : index + 1} of {slides.length}
        </span>
        <button type="button" aria-label="Next" disabled={index >= last} onClick={press(() => go((i) => i + 1))}>
          ›
        </button>
        <button type="button" onClick={press(close)}>
          Stop
        </button>
      </div>
    </div>
  )
}
