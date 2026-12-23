import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { toCanvas, toScreen } from '../editor/camera'
import { movePatches } from '../editor/editor'
import { useEditor } from '../editor/useEditor'
import {
  boundsFromDrag,
  boundsIntersect,
  mapBounds,
  minimumSize,
  resizeBounds,
  unionBounds,
  type Bounds,
  type Handle,
  type Point
} from '../scene/geometry'
import { elementsInOrder, type ElementId, type SceneElement, type ShapeKind } from '../scene/model'
import { SelectionOverlay } from './SelectionOverlay'
import { ShapeView } from './ShapeView'
import { useShortcuts } from './useShortcuts'

/** Movements shorter than this, in screen pixels, count as a click. */
const dragThreshold = 3
const clickSize = { width: 160, height: 120 }

type Gesture = { pointerId: number; start: Point; last: Point; dragging: boolean } & (
  | { type: 'pan' }
  | { type: 'create'; kind: ShapeKind }
  | { type: 'move'; elements: readonly SceneElement[]; clicked: ElementId | null }
  | { type: 'resize'; elements: readonly SceneElement[]; bounds: Bounds; handle: Handle }
  | { type: 'marquee'; initial: readonly ElementId[] }
)

function gridStyle(camera: { x: number; y: number; zoom: number }) {
  // Thin the dots out when zoomed out, so they never merge into a grey wash.
  let spacing = 24 * camera.zoom
  while (spacing < 14) spacing *= 2
  while (spacing > 56) spacing /= 2
  return {
    backgroundSize: `${spacing}px ${spacing}px`,
    backgroundPosition: `${-camera.x * camera.zoom - spacing / 2}px ${-camera.y * camera.zoom - spacing / 2}px`
  }
}

export function Canvas() {
  const { editor, state } = useEditor()
  const { scene, camera, tool, preview } = state
  const svg = useRef<SVGSVGElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [dragBox, setDragBox] = useState<{ bounds: Bounds; kind: ShapeKind | 'marquee' } | null>(null)
  const [panning, setPanning] = useState(false)

  function cancelGesture(): void {
    const current = gesture.current
    if (!current) return
    gesture.current = null
    if (current.type === 'marquee') editor.select(current.initial)
    editor.setPreview({})
    setDragBox(null)
    setPanning(false)
    if (svg.current?.hasPointerCapture(current.pointerId)) svg.current.releasePointerCapture(current.pointerId)
  }

  const spaceHeld = useShortcuts(editor, () => gesture.current !== null, cancelGesture)

  useEffect(() => {
    const element = svg.current!
    const measure = () => editor.setView({ width: element.clientWidth, height: element.clientHeight })
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    measure()

    // React's wheel listener is passive, so it can't stop the page from zooming.
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const scale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 33 : 1
      if (event.ctrlKey) {
        const rect = element.getBoundingClientRect()
        const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top }
        editor.zoomBy(Math.exp(-event.deltaY * scale * 0.0015), anchor)
      } else if (event.shiftKey && event.deltaX === 0) {
        editor.panBy({ x: event.deltaY * scale, y: 0 })
      } else {
        editor.panBy({ x: event.deltaX * scale, y: event.deltaY * scale })
      }
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      observer.disconnect()
      element.removeEventListener('wheel', onWheel)
    }
  }, [editor])

  function screenPoint(event: ReactPointerEvent): Point {
    const rect = svg.current!.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function onPointerDown(event: ReactPointerEvent<SVGSVGElement>): void {
    if (gesture.current || (event.button !== 0 && event.button !== 1)) return
    svg.current!.focus({ preventScroll: true })
    svg.current!.setPointerCapture(event.pointerId)

    const start = screenPoint(event)
    const base = { pointerId: event.pointerId, start, last: start, dragging: false }
    const target = event.target as SVGElement
    const handle = target.dataset.handle as Handle | undefined
    const id = target.dataset.elementId

    if (event.button === 1 || tool === 'hand' || spaceHeld) {
      gesture.current = { ...base, type: 'pan' }
      setPanning(true)
    } else if (tool !== 'select') {
      gesture.current = { ...base, type: 'create', kind: tool }
    } else if (handle) {
      const elements = editor.selectedElements()
      gesture.current = { ...base, type: 'resize', elements, bounds: unionBounds(elements)!, handle }
    } else if (id) {
      const wasSelected = state.selection.includes(id)
      if (event.shiftKey) editor.toggleSelected(id)
      else if (!wasSelected) editor.select([id])
      // Clicking one of several selected shapes picks just that one, unless it turns into a drag.
      const clicked = wasSelected && !event.shiftKey ? id : null
      gesture.current = { ...base, type: 'move', elements: editor.selectedElements(), clicked }
    } else {
      const initial = state.selection
      if (!event.shiftKey) editor.select([])
      gesture.current = { ...base, type: 'marquee', initial }
    }
  }

  function onPointerMove(event: ReactPointerEvent): void {
    const current = gesture.current
    if (!current || current.pointerId !== event.pointerId) return
    const point = screenPoint(event)
    if (!current.dragging && Math.hypot(point.x - current.start.x, point.y - current.start.y) < dragThreshold) return
    current.dragging = true

    const from = toCanvas(camera, current.start)
    const to = toCanvas(camera, point)
    const delta = { x: to.x - from.x, y: to.y - from.y }

    switch (current.type) {
      case 'pan':
        editor.panBy({ x: current.last.x - point.x, y: current.last.y - point.y })
        break
      case 'create':
        setDragBox({ bounds: boundsFromDrag(from, to, event.shiftKey), kind: current.kind })
        break
      case 'move':
        editor.setPreview(movePatches(current.elements, delta))
        break
      case 'resize': {
        const next = resizeBounds(current.bounds, current.handle, delta, event.shiftKey)
        editor.setPreview(
          Object.fromEntries(current.elements.map((e) => [e.id, mapBounds(e, current.bounds, next)]))
        )
        break
      }
      case 'marquee': {
        const bounds = boundsFromDrag(from, to)
        const inside = elementsInOrder(scene)
          .filter((e) => boundsIntersect(bounds, e))
          .map((e) => e.id)
        editor.select(event.shiftKey ? [...new Set([...current.initial, ...inside])] : inside)
        setDragBox({ bounds, kind: 'marquee' })
        break
      }
    }
    current.last = point
  }

  function onPointerUp(event: ReactPointerEvent): void {
    const current = gesture.current
    if (!current || current.pointerId !== event.pointerId) return
    gesture.current = null

    if (current.type === 'create') {
      const from = toCanvas(camera, current.start)
      const drawn = boundsFromDrag(from, toCanvas(camera, screenPoint(event)), event.shiftKey)
      editor.addShape(
        current.kind,
        current.dragging
          ? { ...drawn, width: Math.max(minimumSize, drawn.width), height: Math.max(minimumSize, drawn.height) }
          : { x: from.x - clickSize.width / 2, y: from.y - clickSize.height / 2, ...clickSize }
      )
      editor.setTool('select')
    } else if (current.type === 'move' || current.type === 'resize') {
      if (current.dragging) editor.commitPreview()
      else if (current.type === 'move' && current.clicked) editor.select([current.clicked])
    }
    setDragBox(null)
    setPanning(false)
  }

  const shown = (element: SceneElement): SceneElement => {
    const patch = preview[element.id]
    return patch ? { ...element, ...patch } : element
  }
  const cursor = panning ? 'grabbing' : tool === 'hand' || spaceHeld ? 'grab' : tool === 'select' ? 'default' : 'crosshair'
  const drawing = dragBox && dragBox.kind !== 'marquee' ? { ...dragBox.bounds, kind: dragBox.kind } : null

  return (
    <svg
      ref={svg}
      className="canvas"
      data-cursor={cursor}
      style={{ ...gridStyle(camera), cursor }}
      tabIndex={0}
      role="application"
      aria-label="Drawing canvas"
      onMouseDown={(event) => event.button === 1 && event.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancelGesture}
      onLostPointerCapture={cancelGesture}
    >
      <g transform={`scale(${camera.zoom}) translate(${-camera.x} ${-camera.y})`}>
        {elementsInOrder(scene).map((element) => (
          <ShapeView key={element.id} element={shown(element)} />
        ))}
        {drawing && (
          <ShapeView
            element={{ ...drawing, id: 'drawing', name: '', fill: '#C1D2DE', stroke: '#084A79', strokeWidth: 2, opacity: 0.6 }}
          />
        )}
      </g>
      {tool === 'select' && <SelectionOverlay elements={editor.selectedElements().map(shown)} camera={camera} />}
      {dragBox?.kind === 'marquee' && <rect className="marquee" {...toScreen(camera, dragBox.bounds)} />}
    </svg>
  )
}
