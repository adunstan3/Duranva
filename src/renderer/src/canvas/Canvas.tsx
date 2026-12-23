import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { toCanvas, toScreen } from '../editor/camera'
import { movePatches, resizePatches } from '../editor/transform'
import { useEditor } from '../editor/useEditor'
import {
  boundsFromDrag,
  boundsIntersect,
  minimumSize,
  unionBounds,
  type Bounds,
  type Handle,
  type Point
} from '../scene/geometry'
import { createElement } from '../scene/defaults'
import type { ElementId, ElementKind, SceneElement } from '../scene/model'
import { clickTarget, drawablesIn, isHidden, isLocked, nextLevelTarget, visibleElements } from '../scene/tree'
import type { MenuPosition } from '../panels/ContextMenu'
import { SelectionOverlay } from './SelectionOverlay'
import { ShapeView } from './ShapeView'
import { TextEditor } from './TextEditor'
import { useShortcuts } from './useShortcuts'

/** Movements shorter than this, in screen pixels, count as a click. */
const dragThreshold = 3
const clickSize = { width: 160, height: 120 }
const textWidth = 240

const elementIdOf = (target: Element) => target.closest<SVGElement>('[data-element-id]')?.dataset.elementId

type Gesture = { pointerId: number; start: Point; last: Point; dragging: boolean } & (
  | { type: 'pan' }
  | { type: 'create'; kind: ElementKind }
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

export function Canvas({ onMenu }: { onMenu: (position: MenuPosition) => void }) {
  const { editor, state } = useEditor()
  const { scene, camera, tool, preview, editing } = state
  const svg = useRef<SVGSVGElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [dragBox, setDragBox] = useState<{ bounds: Bounds; kind: ElementKind | 'marquee' } | null>(null)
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
    // A drawing that has just been opened starts out fitted to the view.
    editor.zoomToFit()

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
    // Taking focus finishes any text editing, so read the state after it.
    svg.current!.focus({ preventScroll: true })
    const { tool, selection } = editor.getState()
    svg.current!.setPointerCapture(event.pointerId)

    const start = screenPoint(event)
    const base = { pointerId: event.pointerId, start, last: start, dragging: false }
    const target = event.target as SVGElement
    const handle = target.dataset.handle as Handle | undefined
    const under = elementIdOf(target)
    const id = under && clickTarget(editor.getState().scene, under, selection)

    if (event.button === 1 || tool === 'hand' || spaceHeld) {
      gesture.current = { ...base, type: 'pan' }
      setPanning(true)
    } else if (tool !== 'select') {
      gesture.current = { ...base, type: 'create', kind: tool }
    } else if (handle) {
      const elements = editor.selectedElements()
      gesture.current = { ...base, type: 'resize', elements, bounds: unionBounds(elements)!, handle }
    } else if (id) {
      const wasSelected = selection.includes(id)
      if (event.shiftKey) editor.toggleSelected(id)
      else if (!wasSelected) editor.select([id])
      // Clicking one of several selected shapes picks just that one, unless it turns into a drag.
      const clicked = wasSelected && !event.shiftKey ? id : null
      gesture.current = { ...base, type: 'move', elements: editor.selectedElements(), clicked }
    } else {
      const initial = selection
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
        editor.setPreview(resizePatches(current.elements, current.bounds, current.handle, delta, event.shiftKey))
        break
      }
      case 'marquee': {
        const bounds = boundsFromDrag(from, to)
        const inside = visibleElements(scene)
          .filter((e) => !isLocked(scene, e.id) && boundsIntersect(bounds, e))
          .map((e) => clickTarget(scene, e.id, []))
        editor.select([...new Set(event.shiftKey ? [...current.initial, ...inside] : inside)])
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
      if (current.kind === 'text') {
        if (current.dragging) editor.startNewText(drawn, Math.max(40, drawn.width))
        else editor.startNewText(from, textWidth)
      } else {
        editor.addShape(
          current.kind,
          current.dragging
            ? { ...drawn, width: Math.max(minimumSize, drawn.width), height: Math.max(minimumSize, drawn.height) }
            : { x: from.x - clickSize.width / 2, y: from.y - clickSize.height / 2, ...clickSize }
        )
        editor.setTool('select')
      }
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
  const selected = drawablesIn(scene, state.selection).filter((e) => !isHidden(scene, e.id))
  const outline = dragBox?.kind === 'marquee' || dragBox?.kind === 'text' ? dragBox.bounds : null
  const drawing = dragBox && dragBox.kind !== 'marquee' && !outline ? createElement(dragBox.kind, dragBox.bounds) : null

  function onContextMenu(event: ReactMouseEvent): void {
    event.preventDefault()
    if (gesture.current) return
    const under = elementIdOf(event.target as Element)
    const id = under && clickTarget(scene, under, state.selection)
    if (id && !state.selection.includes(id)) editor.select([id])
    else if (!id && !(event.target as SVGElement).dataset.handle) editor.select([])
    editor.setTool('select')
    onMenu({ x: event.clientX, y: event.clientY })
  }

  function onDoubleClick(event: ReactMouseEvent): void {
    // Pointer capture hides which shape was clicked, so look it up by position.
    const id = document.elementsFromPoint(event.clientX, event.clientY).map(elementIdOf).find(Boolean)
    if (!id || tool !== 'select') return
    const deeper = nextLevelTarget(scene, id, state.selection)
    if (deeper) editor.select([deeper])
    else editor.startEditing(id)
  }

  return (
    <>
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
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      <g transform={`scale(${camera.zoom}) translate(${-camera.x} ${-camera.y})`}>
        {visibleElements(scene).map((element) => (
          <ShapeView key={element.id} element={shown(element)} locked={isLocked(scene, element.id)} hideText={editing?.element.id === element.id} />
        ))}
        {drawing && (
          <g opacity={0.6}>
            <ShapeView element={drawing} />
          </g>
        )}
      </g>
      {tool === 'select' && !editing && (
        <SelectionOverlay
          elements={selected.map(shown)}
          camera={camera}
          locked={selected.some((e) => isLocked(scene, e.id))}
        />
      )}
      {outline && <rect className="marquee" {...toScreen(camera, outline)} />}
    </svg>
    {editing && <TextEditor key={editing.element.id} element={editing.element} camera={camera} />}
    </>
  )
}
