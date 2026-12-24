import { Fragment, useCallback, useEffect, useRef, useState, type DragEvent as ReactDragEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { toCanvas, toScreen } from '../editor/camera'
import { connect, type Connection } from '../arrows/connect'
import { findSnap, type Snap } from '../arrows/attach'
import { constrainAngle, dragHandle, handlesOf, removeStretch, tidyBends, type ArrowHandle } from '../arrows/handles'
import { solveArrow } from '../arrows/solve'
import { straightEnd, straighteningNudge, type StraightEnd } from '../arrows/straight'
import { usePreferences } from '../editor/preferences'
import { snapMove, snapResize, squareNudge, type Guide } from '../editor/snapping'
import { freeMove, limitDrag, limitMove, makesOverlap } from '../editor/bump'
import { movePatches, resizePatches, rotatePatches } from '../editor/transform'
import { useMoving } from './useMoving'
import { useEditor } from '../editor/useEditor'
import {
  boundsFromDrag,
  boundsIntersect,
  boundsOf,
  centreOf,
  minimumSize,
  resizeBounds,
  rotatePoint,
  unionBounds,
  type Bounds,
  type Handle,
  type Point
} from '../scene/geometry'
import { createElement } from '../scene/defaults'
import { equalProportion, regularProportion } from '../scene/outline'
import { elementsInOrder, type ElementId, type ElementKind, type ElementPatch, type SceneElement } from '../scene/model'
import { masterContents } from '../scene/masters'
import { clickTarget, drawablesIn, isHidden, isLocked, nextLevelTarget, visibleElements } from '../scene/tree'
import { cellAt, cellsFor, type CellPlace } from '../text/table'
import { ArrowOverlay, SnapOverlay } from './ArrowOverlay'
import { CellEditor } from './CellEditor'
import { findOwnItem } from '../library/ownItems'
import { memeElements, memePrefix, memes } from '../library/memes'
import { workElements, workPrefix, workTemplates } from '../library/workTemplates'
import { ownPrefix } from '../panels/OwnLibrary'
import { symbolType } from '../panels/symbolType'
import type { MenuPosition } from '../panels/ContextMenu'
import { assetUrl } from '../document/assets'
import { useSession } from '../document/useSession'
import { dragCrop, dragEdge, fullImageBounds, slideImage } from '../images/crop'
import { flipTransform } from '../images/flip'
import { importFiles } from '../import/importFiles'
import { CropOverlay } from './CropOverlay'
import { FindHighlights } from './FindHighlights'
import { Rulers } from './Rulers'
import { SectionLabels, SectionNameField } from './SectionLabels'
import { SelectionOverlay } from './SelectionOverlay'
import { markingBands } from '../text/marking'
import { MarkingMenu } from '../panels/MarkingStrip'
import { markingOf } from '../scene/marking'
import { MarkingBands } from './MarkingBands'
import { ShapeView } from './ShapeView'
import { SquareMark } from './SquareMark'
import { TextEditor } from './TextEditor'
import { isPenTool, penNames, strokeElement, type PenTool } from './pen'
import { useShortcuts } from './useShortcuts'

/** Movements shorter than this, in screen pixels, count as a click. */
const dragThreshold = 3
/** How close, in screen pixels, something has to be to line up with something else. */
const snapReach = 6
/** A little further, because a tiny step in an arrow is so easy to miss. */
const straightReach = 9
/** How far past its own edge, in screen pixels, a picture has to be pulled before it stretches. */
const edgeStop = 10
/** How far, in screen pixels, a stroke may differ from what was drawn. */
const penDetail = 0.6

/** Whether this drag moves one edge of an image, which crops it. */
const cropsAtEdge = ({ elements, handle }: { elements: readonly SceneElement[]; handle: Handle }) =>
  elements.length === 1 && elements[0]!.kind === 'image' && !elements[0]!.equation && handle.length === 1

const clickSize = { width: 160, height: 120 }

/** The box for a new shape. Holding Shift makes it a square, or a polygon whose sides are all as long. */
function drawnBounds(kind: string, from: Point, to: Point, isRegular: boolean, sides: number): Bounds {
  const box = boundsFromDrag(from, to, isRegular)
  if (!isRegular || kind !== 'polygon') return box
  const height = box.width * regularProportion(sides)
  return { ...box, height, y: to.y < from.y ? from.y - height : from.y }
}
const textWidth = 240

/** Whether a box is exactly square, or as tall as `proportion` says, compared to its width. */
const isSquare = ({ width, height }: Bounds, proportion: number) => Math.abs(width * proportion - height) < 0.01 && width > minimumSize
/** Text boxes and tables follow their words, so being square means nothing to them. */
const squares = (kind: ElementKind) => kind !== 'text' && kind !== 'table'

const isWithin = (point: Point, { x, y, width, height }: Bounds) => point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height

const contains = (outer: Bounds, inner: Bounds) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height

/** Settles on nearby eighths of a turn, or on steps of 15 degrees while Shift is held. */
function snapAngle(degrees: number, inSteps: boolean): number {
  if (inSteps) return Math.round(degrees / 15) * 15
  const nearest = Math.round(degrees / 45) * 45
  return Math.abs(degrees - nearest) < 3 ? nearest : degrees
}

const elementIdOf = (target: Element) => target.closest<SVGElement>('[data-section-label]')?.dataset.sectionLabel ??
  target.closest<SVGElement>('[data-element-id]')?.dataset.elementId

type Gesture = { pointerId: number; start: Point; last: Point; dragging: boolean } & (
  | { type: 'pan' }
  | { type: 'create'; kind: ElementKind }
  | { type: 'draw'; tool: PenTool; points: Point[] }
  | { type: 'draw-arrow'; arrow: SceneElement }
  | { type: 'connect'; source: SceneElement; side: number }
  | { type: 'reshape'; arrow: SceneElement; handle: ArrowHandle }
  | { type: 'move'; elements: readonly SceneElement[]; targets: readonly Bounds[]; clicked: ElementId | null }
  | { type: 'resize'; elements: readonly SceneElement[]; targets: readonly Bounds[]; bounds: Bounds; handle: Handle }
  | { type: 'rotate'; elements: readonly SceneElement[]; centre: Point }
  | { type: 'crop'; element: SceneElement; handle: Handle | null }
  /** Starting on an empty part of a section selects things in it. A plain click picks the section. */
  | { type: 'marquee'; initial: readonly ElementId[]; section: ElementId | null }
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
  const { scene, camera, tool, preview, editing, cropping } = state
  const { session, state: { live } } = useSession()
  const moving = useMoving(live, scene)
  const svg = useRef<SVGSVGElement>(null)
  const gesture = useRef<Gesture | null>(null)
  /** Whether the mouse went down beside the section in focus, and whether that ended it. */
  const besideFocus = useRef({ isBeside: false, hasLeft: false })
  /** The first of two clicks: the section under it, and whether it left another. The view can move before the second. */
  const firstClick = useRef<{ section: ElementId | undefined; hasLeft: boolean }>({ section: undefined, hasLeft: false })
  const [dragBox, setDragBox] = useState<{ bounds: Bounds; kind: ElementKind | 'marquee' } | null>(null)
  const [panning, setPanning] = useState(false)
  const [snap, setSnap] = useState<Snap | null>(null)
  const [renaming, setRenaming] = useState<ElementId | null>(null)
  const [markingMenu, setMarkingMenu] = useState<{ section: ElementId; position: MenuPosition } | null>(null)
  const closeMarkingMenu = useCallback(() => setMarkingMenu(null), [])
  const [guides, setGuides] = useState<readonly Guide[]>([])
  /** What's being drawn or resized, while it's exactly square or its sides are all as long. */
  const [square, setSquare] = useState<{ box: Bounds; rotation: number; proportion: number } | null>(null)
  const preferences = usePreferences()
  const { sides } = preferences
  const { showRulers } = preferences
  const [stroke, setStroke] = useState<SceneElement | null>(null)
  const [drawnArrow, setDrawnArrow] = useState<SceneElement | null>(null)
  const [connection, setConnection] = useState<Connection | null>(null)
  const lookup = (id: ElementId) => scene.elements[id]

  function endGesture(): void {
    setDragBox(null)
    setPanning(false)
    setSnap(null)
    setGuides([])
    setSquare(null)
    setDrawnArrow(null)
    setStroke(null)
    setConnection(null)
  }

  /** Holding Ctrl keeps an arrow end from sticking to shapes. */
  function snapFor(event: ReactPointerEvent, point: Point): Snap | null {
    return event.ctrlKey ? null : findSnap(visibleElements(scene), point, camera.zoom)
  }

  /** Moves a dragged arrow end a little if that makes the arrow straight. */
  function straighten(
    event: ReactPointerEvent,
    arrow: SceneElement,
    isStart: boolean,
    to: Point,
    near: Snap | null,
    withEnd: (point: Point, snap: Snap | null) => ElementPatch
  ): StraightEnd | null {
    if (event.ctrlKey || event.shiftKey) return null
    return straightEnd(arrow, isStart, to, near, straightReach / camera.zoom, lookup, withEnd)
  }

  /** What a dragged shape can line up with: everything else in view, except arrows. */
  function snapTargets(moving: readonly SceneElement[]): Bounds[] {
    const { x, y, width, height } = { ...toCanvas(camera, { x: 0, y: 0 }), ...state.view }
    const view = { x, y, width: width / camera.zoom, height: height / camera.zoom }
    const ids = new Set(moving.map((e) => e.id))
    return visibleElements(scene)
      .filter((e) => e.kind !== 'arrow' && !ids.has(e.id))
      .map(boundsOf)
      .filter((bounds) => boundsIntersect(view, bounds))
  }

  function cancelGesture(): void {
    const current = gesture.current
    if (!current) return
    gesture.current = null
    if (current.type === 'marquee') editor.select(current.initial)
    editor.setPreview({})
    endGesture()
    if (svg.current?.hasPointerCapture(current.pointerId)) svg.current.releasePointerCapture(current.pointerId)
  }

  const spaceHeld = useShortcuts(editor, session, () => gesture.current !== null, cancelGesture)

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

  const canvasPoint = (event: ReactMouseEvent): Point => {
    const { left, top } = svg.current!.getBoundingClientRect()
    return toCanvas(camera, { x: event.clientX - left, y: event.clientY - top })
  }

  /** Another cell of the table being typed in, which a click moves to. */
  function editedCellAt(event: ReactMouseEvent): CellPlace | null {
    const isInside = editing?.cell && elementIdOf(event.target as Element) === editing.element.id
    return isInside ? cellAt(editing.element, canvasPoint(event)) : null
  }

  /** New polygons stand flat. */
  const proportionOf = (kind: ElementKind) => equalProportion({ kind, sides, standsFlat: true })

  /** The box for a new shape. A section stops at the edge of another one. */
  function drawnBox(event: ReactPointerEvent, kind: ElementKind, from: Point, to: Point): Bounds {
    const box = freshBox(event, kind, from, to)
    const others = scene.order.map((id) => scene.elements[id]!).filter((e) => e.kind === 'section')
    const none = { x: 0, y: 0 }
    const isFree = (box: Bounds) => freeMove([box], others, none) === none
    if (kind !== 'section' || isFree(box)) return box
    const boxFor = (drag: Point) => drawnBounds(kind, from, { x: from.x + drag.x, y: from.y + drag.y }, event.shiftKey, sides)
    return boxFor(limitDrag({ x: to.x - from.x, y: to.y - from.y }, (drag) => isFree(boxFor(drag))))
  }

  /** Made exactly square if it nearly is, or so that its sides are all as long. */
  function freshBox(event: ReactPointerEvent, kind: ElementKind, from: Point, to: Point): Bounds {
    const box = drawnBounds(kind, from, to, event.shiftKey, sides)
    if (event.shiftKey || event.ctrlKey || !squares(kind)) return box
    const handle = `${to.y < from.y ? 'n' : 's'}${to.x < from.x ? 'w' : 'e'}` as Handle
    const nudge = squareNudge(box, handle, snapReach / camera.zoom, undefined, proportionOf(kind))
    return nudge ? resizeBounds(box, handle, nudge) : box
  }

  function onPointerDown(event: ReactPointerEvent<SVGSVGElement>): void {
    if (gesture.current || (event.button !== 0 && event.button !== 1)) return
    const cell = event.button === 0 ? editedCellAt(event) : null
    if (cell) return editor.editCell(cell)
    // Taking focus finishes any text editing, so read the state after it.
    svg.current!.focus({ preventScroll: true })
    const { tool, selection } = editor.getState()
    svg.current!.setPointerCapture(event.pointerId)

    const start = screenPoint(event)
    const base = { pointerId: event.pointerId, start, last: start, dragging: false }
    const target = event.target as SVGElement
    const { focused } = editor.getState()
    const isBeside = focused !== null && target.dataset.sectionLabel !== focused.id && !isWithin(toCanvas(camera, start), scene.elements[focused.id]!)
    besideFocus.current = { isBeside, hasLeft: false }
    const handle = target.dataset.handle as Handle | undefined
    const under = elementIdOf(target)
    const id = under && clickTarget(editor.getState().scene, under, selection)
    // Drag a section by its name, or anywhere once it's selected.
    const isBackdrop =
      !!id && scene.elements[id]?.kind === 'section' && !selection.includes(id) && !target.dataset.sectionLabel
    const cropped = cropping && scene.elements[cropping]

    if (event.button === 1 || tool === 'hand' || spaceHeld) {
      gesture.current = { ...base, type: 'pan' }
      setPanning(true)
    } else if (cropped && (handle || target.dataset.cropFrame)) {
      gesture.current = { ...base, type: 'crop', element: cropped, handle: handle ?? null }
    } else if (tool === 'arrow' || tool === 'line') {
      const point = toCanvas(camera, start)
      const snapped = snapFor(event, point)
      const origin = snapped?.point ?? point
      const arrow = createElement('arrow', { ...origin, width: 0, height: 0 })
      gesture.current = {
        ...base,
        type: 'draw-arrow',
        arrow: {
          ...arrow,
          ...(tool === 'line' && { endHead: 'none' }),
          startAttachment: snapped?.attachment ?? null
        }
      }
    } else if (isPenTool(tool)) {
      gesture.current = { ...base, type: 'draw', tool, points: [toCanvas(camera, start)] }
    } else if (tool !== 'select') {
      gesture.current = { ...base, type: 'create', kind: tool }
    } else if (target.dataset.connect) {
      const [source] = editor.selectedElements()
      if (source) gesture.current = { ...base, type: 'connect', source, side: Number(target.dataset.connect) }
    } else if (target.dataset.arrowHandle) {
      const [arrow] = editor.selectedElements()
      const picked = arrow && handlesOf(arrow, camera.zoom)[Number(target.dataset.arrowHandle)]
      if (picked) gesture.current = { ...base, type: 'reshape', arrow, handle: picked }
    } else if (handle) {
      const elements = editor.selectedElements()
      const bounds = elements.length === 1 ? elements[0]! : unionBounds(elements.map(boundsOf))!
      gesture.current = { ...base, type: 'resize', elements, targets: snapTargets(elements), bounds, handle }
    } else if (target.dataset.rotate !== undefined) {
      const elements = editor.selectedElements()
      gesture.current = { ...base, type: 'rotate', elements, centre: centreOf(unionBounds(elements.map(boundsOf))!) }
    } else if (id && !isBackdrop) {
      editor.stopCropping()
      const wasSelected = selection.includes(id)
      if (event.shiftKey) editor.toggleSelected(id)
      else if (!wasSelected) editor.select([id])
      // Clicking one of several selected shapes picks just that one, unless it turns into a drag.
      const clicked = wasSelected && !event.shiftKey ? id : null
      const elements = editor.movingElements()
      gesture.current = { ...base, type: 'move', elements, targets: snapTargets(elements), clicked }
    } else {
      const initial = selection
      if (!event.shiftKey) editor.select([])
      gesture.current = { ...base, type: 'marquee', initial, section: isBackdrop ? id : null }
    }
  }

  function onPointerMove(event: ReactPointerEvent): void {
    const current = gesture.current
    if (!current && (tool === 'arrow' || tool === 'line')) setSnap(snapFor(event, toCanvas(camera, screenPoint(event))))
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
      case 'draw': {
        if (event.shiftKey) current.points = [from, constrainAngle(from, to)]
        else {
          // Browsers bundle quick movements together, and leaving any out makes curves look clumsy.
          const all = event.nativeEvent.getCoalescedEvents?.() ?? []
          const { left, top } = svg.current!.getBoundingClientRect()
          const steps = all.map((e) => toCanvas(camera, { x: e.clientX - left, y: e.clientY - top }))
          current.points.push(...(steps.length > 0 ? steps : [to]))
        }
        setStroke(strokeElement(current.points, current.tool, preferences[current.tool], penDetail / camera.zoom))
        break
      }
      case 'draw-arrow': {
        const origin = current.arrow.points[0]!
        const near = snapFor(event, to)
        const withEnd = (end: Point, snap: Snap | null) => ({ points: [origin, end], endAttachment: snap?.attachment ?? null })
        const straight = straighten(event, current.arrow, false, to, near, withEnd)
        const found = straight ? straight.snap : near
        const end = straight?.point ?? found?.point ?? (event.shiftKey ? constrainAngle(origin, to) : to)
        const arrow = { ...current.arrow, ...withEnd(end, found) }
        setSnap(found)
        setDrawnArrow({ ...arrow, ...solveArrow(arrow, lookup) })
        break
      }
      case 'connect': {
        const { source, side } = current
        const near = event.ctrlKey ? null : findSnap(visibleElements(scene), to, camera.zoom, source.id)
        const straight = straighten(event, connect(source, side, to, near).arrow, false, to, near, (end, snap) => connect(source, side, end, snap).arrow)
        const found = straight ? straight.snap : near
        setSnap(found)
        setConnection(connect(source, side, straight?.point ?? to, found))
        break
      }
      case 'reshape': {
        const { arrow, handle } = current
        const near = handle.type === 'end' ? snapFor(event, to) : null
        const neighbour = handle.type === 'end' ? arrow.points.at(handle.index === 0 ? 1 : -2)! : null
        const straight =
          handle.type === 'end'
            ? straighten(event, arrow, handle.index === 0, to, near, (end, snap) => dragHandle(arrow, handle, end, snap))
            : null
        const found = straight ? straight.snap : near
        const target = straight?.point ?? (neighbour && event.shiftKey ? constrainAngle(neighbour, to) : to)
        setSnap(found)
        editor.setPreview({ [arrow.id]: dragHandle(arrow, handle, target, found, event.ctrlKey ? 0 : snapReach / camera.zoom) })
        break
      }
      case 'create': {
        const bounds = drawnBox(event, current.kind, from, to)
        const proportion = proportionOf(current.kind)
        setSquare(isSquare(bounds, proportion) && squares(current.kind) ? { box: bounds, rotation: 0, proportion } : null)
        setDragBox({ bounds, kind: current.kind })
        break
      }
      case 'move': {
        const shapes = current.elements.filter((e) => e.kind !== 'arrow')
        const box = unionBounds(shapes.map(boundsOf))
        const snapped =
          box && !event.ctrlKey
            ? snapMove(
                { ...box, x: box.x + delta.x, y: box.y + delta.y },
                current.targets,
                snapReach / camera.zoom,
                straighteningNudge(scene, current.elements, delta, straightReach / camera.zoom)
              )
            : null
        const { x, y } = snapped?.nudge ?? { x: 0, y: 0 }
        const wanted = { x: delta.x + x, y: delta.y + y }
        const free = limitMove(scene, current.elements, wanted)
        setGuides(free === wanted ? (snapped?.guides ?? []) : [])
        editor.setPreview(movePatches(current.elements, free))
        break
      }
      case 'resize': {
        // Pictures keep their proportions from the corners unless Shift is held. Shapes do the opposite.
        const { elements, handle } = current
        const isPicture = elements.length === 1 && (elements[0]!.kind === 'symbol' || elements[0]!.kind === 'coverage' || elements[0]!.equation !== '' || (elements[0]!.kind === 'image' && handle.length === 2))
        const keepAspect = !cropsAtEdge(current) && event.shiftKey !== isPicture
        const isTurned = elements.length === 1 && elements[0]!.rotation !== 0
        const snapped =
          keepAspect || isTurned || event.ctrlKey
            ? null
            : snapResize(resizeBounds(current.bounds, handle, delta), handle, current.targets, snapReach / camera.zoom)
        const { x, y } = snapped?.nudge ?? { x: 0, y: 0 }
        const drag = { x: delta.x + x, y: delta.y + y }
        const patchesFor = (drag: Point) =>
          cropsAtEdge(current)
            ? { [elements[0]!.id]: dragEdge(elements[0]!, handle, drag, edgeStop / camera.zoom) }
            : resizePatches(elements, current.bounds, handle, drag, keepAspect)
        let patches = patchesFor(drag)
        let guides = snapped?.guides ?? []

        const only = elements.length === 1 && !keepAspect && !event.ctrlKey && squares(elements[0]!.kind) ? elements[0]! : null
        const resized = only && { ...only, ...patches[only.id] }
        const proportion = only ? equalProportion(only) : 1
        const nudge = resized && squareNudge(resized, handle, snapReach / camera.zoom, x ? 'x' : y ? 'y' : undefined, proportion)
        let squared = null
        if (only && nudge) {
          // The nudge is along the sides of the shape, which may be turned.
          const further = rotatePoint(nudge, { x: 0, y: 0 }, only.rotation)
          const next = patchesFor({ x: drag.x + further.x, y: drag.y + further.y })
          const box = { ...only, ...next[only.id] }
          // Words or the edge of a picture can keep it from getting there.
          if (isSquare(box, proportion)) {
            patches = next
            guides = guides.filter(({ axis }) => Math.abs(nudge[axis]) < 0.01)
            squared = { box, rotation: only.rotation, proportion }
          }
        }
        if (makesOverlap(scene, patches)) {
          patches = patchesFor(limitDrag(drag, (part) => !makesOverlap(scene, patchesFor(part))))
          guides = []
          squared = null
        }
        setSquare(squared)
        setGuides(guides)
        editor.setPreview(patches)
        break
      }
      case 'crop': {
        const { element, handle } = current
        editor.setPreview({ [element.id]: handle ? dragCrop(element, handle, delta) : slideImage(element, delta) })
        break
      }
      case 'rotate': {
        const { elements, centre } = current
        const angle = (p: Point) => (Math.atan2(p.y - centre.y, p.x - centre.x) * 180) / Math.PI
        const initial = elements.length === 1 ? elements[0]!.rotation : 0
        const wanted = initial + angle(to) - angle(from)
        editor.setPreview(rotatePatches(elements, centre, snapAngle(wanted, event.shiftKey) - initial))
        break
      }
      case 'marquee': {
        const bounds = boundsFromDrag(from, to)
        const inside = visibleElements(scene)
          .filter((e) => !isLocked(scene, e.id) && boundsIntersect(bounds, boundsOf(e)))
          // A section only counts when it's completely inside.
          .filter((e) => e.kind !== 'section' || contains(bounds, e))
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
    if (besideFocus.current.isBeside && editor.getState().focused) {
      besideFocus.current.hasLeft = true
      // Whatever was just drawn or moved there stays in view.
      editor.leaveFocus(!current.dragging && tool === 'select')
    }

    if (current.type === 'draw') {
      editor.addStroke(strokeElement(current.points, current.tool, preferences[current.tool], penDetail / camera.zoom), penNames[current.tool])
    } else if (current.type === 'draw-arrow') {
      const [origin] = current.arrow.points
      // A click without a drag makes an arrow of a useful length.
      const points = [origin!, { x: origin!.x + clickSize.width, y: origin!.y }]
      editor.addArrow(drawnArrow ?? { ...current.arrow, points })
      editor.setTool('select')
    } else if (current.type === 'connect') {
      editor.addConnection(connection ?? connect(current.source, current.side, null))
    } else if (current.type === 'reshape') {
      if (current.dragging) {
        const { arrow } = current
        const reshaped = { ...arrow, ...editor.getState().preview[arrow.id] }
        const { startAttachment, endAttachment } = reshaped
        const tidied = tidyBends(reshaped, lookup, camera.zoom)
        editor.setPreview({ [arrow.id]: { ...tidied, startAttachment, endAttachment } })
        editor.commitPreview()
      }
    } else if (current.type === 'create') {
      const from = toCanvas(camera, current.start)
      const drawn = drawnBox(event, current.kind, from, toCanvas(camera, screenPoint(event)))
      if (current.kind === 'text') {
        if (current.dragging) editor.startNewText(drawn, Math.max(40, drawn.width))
        else editor.startNewText(from, textWidth)
      } else {
        const size =
          current.kind === 'table'
            ? { width: 420, height: 120 }
            : current.kind === 'polygon'
              ? { width: 140, height: 140 * regularProportion(sides) }
              : clickSize
        editor.addShape(
          current.kind,
          current.dragging
            ? { ...drawn, width: Math.max(minimumSize, drawn.width), height: Math.max(minimumSize, drawn.height) }
            : { x: from.x - size.width / 2, y: from.y - size.height / 2, ...size },
          current.kind === 'polygon' ? { sides } : current.kind === 'table' && current.dragging ? { cells: cellsFor(drawn) } : {}
        )
        editor.setTool('select')
        // An empty note or table is no use, so typing starts straight away.
        if (current.kind === 'note' || current.kind === 'table') editor.startEditing(editor.getState().selection[0]!)
      }
    } else if (current.type === 'marquee') {
      const locked = current.dragging ? null : lockedAt(event, current.initial)
      if (locked) editor.select(event.shiftKey ? [...new Set([...current.initial, locked])] : [locked])
      else if (!current.dragging && current.section) {
        editor.select([...(event.shiftKey ? current.initial : []), current.section])
      }
    } else if (current.type === 'move' || current.type === 'resize' || current.type === 'rotate' || current.type === 'crop') {
      if (current.dragging) editor.commitPreview()
      else if (current.type === 'move' && current.clicked) editor.select([current.clicked])
    }
    endGesture()
  }

  const shown = (element: SceneElement): SceneElement => {
    if (editing?.element.id === element.id) return editing.element
    const [theirs, mine] = [moving[element.id], preview[element.id]]
    return theirs || mine ? { ...element, ...theirs, ...mine } : element
  }
  const cursor = panning ? 'grabbing' : tool === 'hand' || spaceHeld ? 'grab' : tool === 'select' ? 'default' : 'crosshair'
  const selected = drawablesIn(scene, state.selection).filter((e) => !isHidden(scene, e.id))
  // While an edge is dragged, the hidden part of the picture shows faintly.
  const croppedNow = !cropping && selected.length === 1 && selected[0]!.kind === 'image' && preview[selected[0]!.id]?.crop ? shown(selected[0]!) : null
  const outline = dragBox?.kind === 'marquee' || dragBox?.kind === 'text' ? dragBox.bounds : null
  const drawing = dragBox && dragBox.kind !== 'marquee' && !outline ? { ...createElement(dragBox.kind, dragBox.bounds), sides, ...(dragBox.kind === 'table' && { cells: cellsFor(dragBox.bounds) }) } : null

  /** What a click on something locked selects. Dragging and drawing pass straight through it. */
  function lockedAt(event: ReactMouseEvent, selection: readonly ElementId[]): ElementId | null {
    const ignored = [...svg.current!.querySelectorAll<SVGElement>('[data-element-id][pointer-events="none"]')]
    for (const element of ignored) element.style.pointerEvents = 'auto'
    const top = document.elementsFromPoint(event.clientX, event.clientY).map(elementIdOf).find(Boolean)
    for (const element of ignored) element.style.pointerEvents = ''
    return top && isLocked(scene, top) ? clickTarget(scene, top, selection) : null
  }

  /** The section whose classification is under the mouse. These are drawn above everything else. */
  function markedSectionAt({ x, y }: Point): ElementId | undefined {
    return visibleElements(scene).findLast((e) => {
      const marking = e.kind === 'section' && !e.isMaster && markingOf(e, scene.settings)
      return marking && markingBands(marking, e).bands.some((b) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height)
    })?.id
  }

  function onContextMenu(event: ReactMouseEvent): void {
    event.preventDefault()
    if (gesture.current) return
    const marked = markedSectionAt(canvasPoint(event))
    if (marked) return setMarkingMenu({ section: marked, position: { x: event.clientX, y: event.clientY } })
    const under = elementIdOf(event.target as Element)
    const id = under ? clickTarget(scene, under, state.selection) : lockedAt(event, state.selection)
    if (id && !state.selection.includes(id)) editor.select([id])
    // The controls of what's selected, such as the bends of an arrow, belong to it.
    else if (!id && !(event.target as Element).closest('.selection')) editor.select([])
    editor.setTool('select')
    const table = id ? scene.elements[id] : undefined
    editor.pointAtCell(id ?? '', table?.kind === 'table' ? cellAt(table, canvasPoint(event)) : null)
    onMenu({ x: event.clientX, y: event.clientY })
  }

  function onDrop(event: ReactDragEvent): void {
    event.preventDefault()
    const { left, top } = svg.current!.getBoundingClientRect()
    const centre = toCanvas(camera, { x: event.clientX - left, y: event.clientY - top })
    const symbol = event.dataTransfer.getData(symbolType)
    const meme = symbol.startsWith(memePrefix) && memes.find(({ id }) => id === symbol.slice(memePrefix.length))
    const template = symbol.startsWith(workPrefix) && workTemplates.find(({ id }) => id === symbol.slice(workPrefix.length))
    if (template) {
      editor.addCopies(workElements(template), centre, false)
    } else if (meme) {
      memeElements(meme).then((elements) => editor.addCopies(elements, centre, false)).catch(session.report)
    } else if (symbol.startsWith(ownPrefix)) {
      const item = findOwnItem(symbol.slice(ownPrefix.length))
      if (item) editor.addCopies(elementsInOrder(item.scene), centre)
    }
    else if (symbol) editor.addSymbol(symbol, centre)
    else importFiles(session, editor, [...event.dataTransfer.files], centre).catch(session.report)
  }

  function onClick(event: ReactMouseEvent): void {
    if (event.detail !== 1) return
    const point = canvasPoint(event)
    const section = editor.focusableSections().findLast((e) => isWithin(point, e))?.id
    firstClick.current = { section, hasLeft: besideFocus.current.hasLeft }
  }

  function onDoubleClick(event: ReactMouseEvent): void {
    const { section, hasLeft } = firstClick.current
    // The view is already moving back, so whatever is under the mouse now isn't what was clicked.
    if (hasLeft) return section ? editor.focusSection(section) : undefined
    const grabbed = document.elementsFromPoint(event.clientX, event.clientY)[0]
    const index = grabbed instanceof SVGCircleElement ? grabbed.dataset.arrowHandle : undefined
    const [arrow] = editor.selectedElements()
    if (index && arrow) {
      // Double-clicking a bend removes it.
      const handle = handlesOf(arrow, camera.zoom)[Number(index)]
      const patch =
        handle?.type === 'bend'
          ? { points: arrow.points.toSpliced(handle.index, 1) }
          : handle?.type === 'slide' && arrow.points.length > 2
            ? removeStretch(arrow, handle)
            : null
      if (patch) {
        editor.setPreview({ [arrow.id]: patch })
        editor.commitPreview()
        return
      }
    }
    // Pointer capture hides which shape was clicked, so look it up by position.
    const id = document.elementsFromPoint(event.clientX, event.clientY).map(elementIdOf).find(Boolean)
    if (tool !== 'select') return
    if (grabbed instanceof SVGElement && grabbed.dataset.sectionLabel) return setRenaming(grabbed.dataset.sectionLabel)
    if (!id || scene.elements[id]?.kind === 'section') {
      if (section) editor.focusSection(section)
      return
    }
    const deeper = nextLevelTarget(scene, id, state.selection)
    if (deeper) editor.select([deeper])
    else editor.startEditing(id)
  }

  const inFocus = state.focused && scene.elements[state.focused.id]
  const lit = inFocus && toScreen(camera, shown(inFocus))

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
      // Moving to another cell keeps the typing going, so the canvas must not take the focus.
      onMouseDown={(event) => (event.button === 1 || (event.button === 0 && editedCellAt(event))) && event.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancelGesture}
      onLostPointerCapture={cancelGesture}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      onDragOver={(event) => event.dataTransfer.types.some((type) => type === 'Files' || type === symbolType) && event.preventDefault()}
      onDrop={onDrop}
    >
      <g transform={`scale(${camera.zoom}) translate(${-camera.x} ${-camera.y})`}>
        {visibleElements(scene).map((element) => (
          <Fragment key={element.id}>
            <ShapeView element={shown(element)} locked={isLocked(scene, element.id)} hideText={editing?.element.id === element.id} hiddenCell={editing?.cell && editing.element.id === element.id ? `${editing.cell.row} ${editing.cell.column}` : undefined} />
            {element.kind === 'section' && element.master && (
              <g className="from-master">
                {masterContents(scene, shown(element)).map((part) => (
                  <ShapeView key={part.id} element={part} />
                ))}
              </g>
            )}
          </Fragment>
        ))}
        {visibleElements(scene)
          .filter((e) => e.kind === 'section')
          .map((page) => {
            const marking = markingOf(page, scene.settings)
            return marking && <MarkingBands key={page.id} marking={marking} area={shown(page)} />
          })}
        {state.find?.query && <FindHighlights elements={visibleElements(scene).map(shown)} find={state.find} />}
        {croppedNow && (
          <image
            className="cropped-away"
            href={croppedNow.asset ? assetUrl(croppedNow.asset) : undefined}
            opacity={0.3}
            preserveAspectRatio="none"
            transform={`rotate(${croppedNow.rotation} ${centreOf(croppedNow).x} ${centreOf(croppedNow).y}) ${flipTransform(croppedNow, fullImageBounds(croppedNow)) ?? ''}`}
            {...fullImageBounds(croppedNow)}
          />
        )}
        {editing?.isNew && <ShapeView element={editing.element} hideText />}
        {drawnArrow && <ShapeView element={drawnArrow} />}
        {stroke && <ShapeView element={stroke} />}
        {connection && (
          <g opacity={0.6}>
            {connection.copy && <ShapeView element={connection.copy} />}
            <ShapeView element={connection.arrow} />
          </g>
        )}
        {drawing && (
          <g opacity={0.6}>
            <ShapeView element={drawing} />
          </g>
        )}
      </g>
      <SectionLabels sections={visibleElements(scene).filter((e) => e.kind === 'section').map(shown)} camera={camera} hidden={renaming} find={state.find} />
      {guides.map(({ axis, at, from, to }) => {
        const box = axis === 'x' ? { x: at, y: from, width: 0, height: to - from } : { x: from, y: at, width: to - from, height: 0 }
        const { x, y, width, height } = toScreen(camera, box)
        return <line key={`${axis}${at}`} className="guide" data-testid="guide" x1={x} y1={y} x2={x + width} y2={y + height} />
      })}
      {lit && <path className="around-section" data-testid="around-section" fillRule="evenodd" d={`M0 0H${state.view.width}V${state.view.height}H0ZM${lit.x} ${lit.y}h${lit.width}v${lit.height}h${-lit.width}Z`} />}
      {square && <SquareMark {...square} camera={camera} />}
      {snap && <SnapOverlay snap={snap} camera={camera} />}
      {cropping && scene.elements[cropping] ? (
        <CropOverlay element={shown(scene.elements[cropping])} camera={camera} />
      ) : tool === 'select' && !editing && selected.length === 1 && selected[0]!.kind === 'arrow' ? (
        <ArrowOverlay
          arrow={shown(selected[0]!)}
          camera={camera}
          locked={state.limits.isReadOnly || isLocked(scene, selected[0]!.id)}
        />
      ) : tool === 'select' && !editing && (
        <SelectionOverlay
          elements={selected.map(shown)}
          camera={camera}
          locked={state.limits.isReadOnly || selected.some((e) => isLocked(scene, e.id))}
        />
      )}
      {outline && <rect className="marquee" {...toScreen(camera, outline)} />}
    </svg>
    {renaming && scene.elements[renaming] && (
      <SectionNameField section={scene.elements[renaming]} camera={camera} onDone={() => setRenaming(null)} />
    )}
    {markingMenu && <MarkingMenu {...markingMenu} onClose={closeMarkingMenu} />}
    {showRulers && <Rulers camera={camera} view={state.view} selection={unionBounds(selected.map(shown).map(boundsOf))} />}
    {editing?.cell && <CellEditor key={editing.element.id} table={editing.element} place={editing.cell} camera={camera} onMenu={onMenu} />}
    {editing && !editing.cell && <TextEditor key={editing.element.id} element={editing.element} camera={camera} />}
    </>
  )
}
