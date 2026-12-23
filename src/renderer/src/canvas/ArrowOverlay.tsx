import { anchorsOf, type Snap } from '../arrows/attach'
import { drawArrow } from '../arrows/drawing'
import { handlesOf } from '../arrows/handles'
import { toScreen, type Camera } from '../editor/camera'
import type { Point } from '../scene/geometry'
import type { SceneElement } from '../scene/model'
import { outlineOf } from '../scene/outline'

const onScreen = (camera: Camera, point: Point) => {
  const { x, y } = toScreen(camera, { ...point, width: 0, height: 0 })
  return { x, y }
}

/** Highlights the shape an arrow end is about to stick to, and its side points. */
export function SnapOverlay({ snap, camera }: { snap: Snap; camera: Camera }) {
  const outline = outlineOf(snap.target).map((point) => onScreen(camera, point))
  const end = onScreen(camera, snap.point)
  return (
    <g className="snap" data-testid="snap">
      <polygon points={outline.map(({ x, y }) => `${x},${y}`).join(' ')} />
      {anchorsOf(snap.target).map((anchor, i) => {
        const { x, y } = onScreen(camera, anchor)
        return <circle key={i} cx={x} cy={y} r={4} />
      })}
      <circle className="snap-end" cx={end.x} cy={end.y} r={7} />
    </g>
  )
}

interface Props {
  arrow: SceneElement
  camera: Camera
  locked: boolean
}

export function ArrowOverlay({ arrow, camera, locked }: Props) {
  const attachments = [arrow.startAttachment, arrow.endAttachment]
  const handles = locked ? [] : handlesOf(arrow, camera.zoom)
  return (
    <g className="selection">
      <path
        className={locked ? 'outline locked' : 'outline'}
        data-testid="selection-box"
        d={drawArrow({ ...arrow, path: arrow.path.map((point) => onScreen(camera, point)) }).hitArea}
      />
      {/* A stretch between two corners can be grabbed anywhere, not just by its handle. */}
      {handles.map((handle, i) => {
        if (handle.type !== 'slide' || !handle.line) return null
        const [a, b] = handle.line.map((point) => onScreen(camera, point)) as [Point, Point]
        return <line key={i} className={`arrow-stretch slide-${handle.axis}`} data-arrow-handle={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      })}
      {handles.map((handle, i) => {
          const { x, y } = onScreen(camera, handle.at)
          const isAttached = handle.type === 'end' && attachments[handle.index === 0 ? 0 : 1]
          const kind = handle.type === 'slide' ? `slide slide-${handle.axis}` : handle.type
          return (
            <circle
              key={i}
              className={`arrow-handle ${kind}${isAttached ? ' attached' : ''}`}
              data-arrow-handle={i}
              data-handle-type={handle.type}
              cx={x}
              cy={y}
              r={handle.type === 'segment' || handle.type === 'slide' ? 5 : 6.5}
            />
          )
        })}
    </g>
  )
}
