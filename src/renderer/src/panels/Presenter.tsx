import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { MarkingBands } from '../canvas/MarkingBands'
import { ShapeView } from '../canvas/ShapeView'
import { fitBounds, maximumZoom, toCanvas, toScreen, zoomAt, type Camera } from '../editor/camera'
import { findCommand } from '../editor/commands'
import { useEditor } from '../editor/useEditor'
import { pictureTarget } from '../export/targets'
import { markingOf } from '../scene/marking'
import type { Bounds, Point } from '../scene/geometry'
import { pagesIn } from '../scene/masters'
import type { ElementId } from '../scene/model'
import { MarkingStrip } from './MarkingStrip'
import { ZoomIndicator } from './ZoomIndicator'

/** What's in the middle of the screen, so that it stays there when the window grows. */
interface Place extends Point {
  readonly zoom: number
}

const idleTime = 2500
const moveTime = 350
const margin = 24

const placeOf = ({ x, y, zoom }: Camera, view: { width: number; height: number }): Place => ({
  x: x + view.width / zoom / 2,
  y: y + view.height / zoom / 2,
  zoom
})

/**
 * The drawing filling the screen, to look around in but not to change. Double-clicking a section
 * brings it to the middle and dims the rest, until there's a click beside it.
 */
export function Presenter() {
  const { editor, state } = useEditor()
  const { scene } = state
  const { marking } = scene.settings
  const elements = useMemo(() => pictureTarget(scene, '')?.elements ?? [], [scene])
  const sections = useMemo(() => pagesIn(scene), [scene])
  const [view, setView] = useState(state.view)
  const [place, setPlace] = useState(() => placeOf(state.camera, state.view))
  /** A new object each time, so that focusing on the same section again brings it back to the middle. */
  const [focused, setFocused] = useState<{ id: ElementId } | null>(null)
  /** The zoom the user chose, which is shown for a moment. */
  const [chosenZoom, setChosenZoom] = useState(state.camera.zoom)
  const [lastMove, setLastMove] = useState(0)
  const [isIdle, setIsIdle] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const frame = useRef(0)
  const latest = useRef(place)
  const beforeFocus = useRef<Place | null>(null)
  const drag = useRef<{ pointerId: number; at: Point } | null>(null)
  /** Where the view is going, or is when it's still. */
  const goal = useRef(place)
  /** Set while the mouse is down, so that the end of a drag doesn't count as a click. */
  const pressedAt = useRef<Point>({ x: 0, y: 0 })
  /** The section under the first of two clicks. The view can move before the second. */
  const clicked = useRef<ElementId | undefined>(undefined)

  const camera: Camera = { x: place.x - view.width / place.zoom / 2, y: place.y - view.height / place.zoom / 2, zoom: place.zoom }
  const section = sections.find((s) => s.id === focused?.id)

  const jumpTo = useCallback((next: Place) => {
    cancelAnimationFrame(frame.current)
    latest.current = next
    goal.current = next
    setPlace(next)
  }, [])

  const glideTo = useCallback(
    (to: Place) => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return jumpTo(to)
      cancelAnimationFrame(frame.current)
      goal.current = to
      const from = latest.current
      const start = performance.now()
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / moveTime))
        const eased = 1 - (1 - t) ** 3
        const mix = (a: number, b: number) => a + (b - a) * eased
        latest.current = t === 1 ? to : { x: mix(from.x, to.x), y: mix(from.y, to.y), zoom: from.zoom * (to.zoom / from.zoom) ** eased }
        setPlace(latest.current)
        if (t < 1) frame.current = requestAnimationFrame(step)
      }
      frame.current = requestAnimationFrame(step)
    },
    [jumpTo]
  )

  /** Changes the camera at once, for whatever the user does with the mouse or keys. */
  const change = useCallback(
    (update: (camera: Camera) => Camera) => {
      const { clientWidth: width, clientHeight: height } = svg.current!
      const { x, y, zoom } = latest.current
      const next = update({ x: x - width / zoom / 2, y: y - height / zoom / 2, zoom })
      jumpTo(placeOf(next, { width, height }))
      return next
    },
    [jumpTo]
  )
  const zoomTo = useCallback(
    (pick: (zoom: number) => number, anchor?: Point) => {
      const { clientWidth, clientHeight } = svg.current!
      const next = change((c) => zoomAt(c, anchor ?? { x: clientWidth / 2, y: clientHeight / 2 }, pick(c.zoom)))
      setChosenZoom(next.zoom)
    },
    [change]
  )

  const focus = useCallback((id: ElementId | undefined) => {
    if (!id) return
    beforeFocus.current ??= goal.current
    setFocused({ id })
  }, [])
  const leaveFocus = useCallback(() => {
    if (beforeFocus.current) glideTo(beforeFocus.current)
    beforeFocus.current = null
    setFocused(null)
  }, [glideTo])

  const edgeColour = marking?.colour
  useEffect(() => {
    void window.duranva.setFullScreen(true, edgeColour)
    return () => {
      cancelAnimationFrame(frame.current)
      void window.duranva.setFullScreen(false)
    }
  }, [edgeColour])

  useEffect(() => {
    const element = svg.current!
    const observer = new ResizeObserver(() => setView({ width: element.clientWidth, height: element.clientHeight }))
    observer.observe(element)
    // React's wheel listener is passive, so it can't stop the page from zooming.
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const scale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 33 : 1
      const [dx, dy] = [event.deltaX * scale, event.deltaY * scale]
      if (event.ctrlKey) {
        const { left, top } = element.getBoundingClientRect()
        return zoomTo((zoom) => zoom * Math.exp(-dy * 0.0015), { x: event.clientX - left, y: event.clientY - top })
      }
      const isSideways = event.shiftKey && dx === 0
      change((c) => ({ ...c, x: c.x + (isSideways ? dy : dx) / c.zoom, y: c.y + (isSideways ? 0 : dy) / c.zoom }))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      observer.disconnect()
      element.removeEventListener('wheel', onWheel)
    }
  }, [change, zoomTo])

  // Fits the section again when the window grows to fill the screen.
  useEffect(() => {
    const target = focused && sections.find((s) => s.id === focused.id)
    if (target) glideTo(placeOf(fitBounds(target, view, margin, maximumZoom), view))
  }, [focused, sections, view, glideTo])

  useEffect(() => {
    const timer = setTimeout(() => setIsIdle(true), idleTime)
    return () => clearTimeout(timer)
  }, [lastMove])

  useEffect(() => {
    const step = (by: number) => () => {
      const index = sections.findIndex((s) => s.id === focused?.id)
      focus(sections[index < 0 ? 0 : Math.min(sections.length - 1, Math.max(0, index + by))]?.id)
    }
    const keys: Record<string, () => void> = {
      ArrowRight: step(1),
      ArrowDown: step(1),
      PageDown: step(1),
      ' ': step(1),
      ArrowLeft: step(-1),
      ArrowUp: step(-1),
      PageUp: step(-1),
      Home: () => focus(sections[0]?.id),
      End: () => focus(sections.at(-1)?.id),
      Escape: () => (focused ? leaveFocus() : editor.openDialog(null))
    }
    const commands: Record<string, () => void> = {
      'Zoom in': () => zoomTo((zoom) => zoom * 1.25),
      'Zoom out': () => zoomTo((zoom) => zoom * 0.8),
      'Zoom to 100%': () => zoomTo(() => 1),
      'Fit everything': () => {
        const everything = pictureTarget(scene, '')
        if (everything) glideTo(placeOf(fitBounds(everything.bounds, view), view))
      },
      'Presentation mode': () => editor.openDialog(null)
    }
    // Nothing gets through to the drawing, which can't be changed from here.
    const onKeyDown = (event: KeyboardEvent) => {
      event.stopPropagation()
      event.preventDefault()
      const action = commands[findCommand(event, editor)?.label ?? ''] ?? keys[event.key]
      action?.()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [editor, scene, sections, focused, view, focus, leaveFocus, glideTo, zoomTo])

  function onPointerMove(event: ReactPointerEvent): void {
    setIsIdle(false)
    setLastMove(Date.now())
    const from = drag.current
    if (from?.pointerId !== event.pointerId) return
    const [dx, dy] = [event.clientX - from.at.x, event.clientY - from.at.y]
    drag.current = { pointerId: event.pointerId, at: { x: event.clientX, y: event.clientY } }
    if (dx || dy) change((c) => ({ ...c, x: c.x - dx / c.zoom, y: c.y - dy / c.zoom }))
  }

  /** A click beside the section in focus goes back to the whole drawing. */
  function onClick(event: ReactMouseEvent): void {
    const { x, y } = pressedAt.current
    if (event.detail > 1 || Math.hypot(event.clientX - x, event.clientY - y) > 3) return
    const { left, top } = svg.current!.getBoundingClientRect()
    const point = toCanvas(camera, { x: event.clientX - left, y: event.clientY - top })
    const isInside = (s: Bounds) => point.x >= s.x && point.x <= s.x + s.width && point.y >= s.y && point.y <= s.y + s.height
    clicked.current = sections.findLast(isInside)?.id
    if (section && !isInside(section)) leaveFocus()
  }

  const lit = section && toScreen(camera, section)
  return (
    <div className={isIdle ? 'presenter idle' : 'presenter'} role="dialog" aria-label="Presentation" onPointerDown={(event) => (pressedAt.current = { x: event.clientX, y: event.clientY })} onClick={onClick}>
      <MarkingStrip />
      <div className="canvas-area">
        <svg
          ref={svg}
          onPointerDown={(event) => {
            if (event.button > 1) return
            event.preventDefault()
            event.currentTarget.setPointerCapture(event.pointerId)
            drag.current = { pointerId: event.pointerId, at: { x: event.clientX, y: event.clientY } }
          }}
          onPointerMove={onPointerMove}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onDoubleClick={() => focus(clicked.current)}
        >
          <g transform={`scale(${camera.zoom}) translate(${-camera.x} ${-camera.y})`}>
            {elements.map((element) => (
              <ShapeView key={element.id} element={element} scale={scene.settings.scale} />
            ))}
            {sections.map((page) => {
              const own = markingOf(page, scene.settings)
              return own && <MarkingBands key={page.id} marking={own} area={page} />
            })}
          </g>
          {lit && (
            <path
              className="around-section"
              data-testid="around-section"
              fillRule="evenodd"
              d={`M0 0H${view.width}V${view.height}H0ZM${lit.x} ${lit.y}h${lit.width}v${lit.height}h${-lit.width}Z`}
            />
          )}
        </svg>
        {/* It would cover the classification of a section in focus. */}
        {!section && (
          <p className="presenter-hint">
            {sections.length > 0 && 'Double-click a section to focus on it. '}
            Press Esc to leave.
          </p>
        )}
        <ZoomIndicator zoom={chosenZoom} />
      </div>
      <MarkingStrip />
    </div>
  )
}
