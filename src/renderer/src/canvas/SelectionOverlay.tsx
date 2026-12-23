import { canConnect } from '../arrows/connect'
import { toScreen, type Camera } from '../editor/camera'
import { boundsOf, centreOf, handles, unionBounds, type Bounds, type Handle } from '../scene/geometry'
import type { SceneElement } from '../scene/model'

const handleSize = 10

function handlePosition(box: Bounds, handle: Handle): { x: number; y: number } {
  return {
    x: box.x + (handle.includes('w') ? 0 : handle.includes('e') ? box.width : box.width / 2),
    y: box.y + (handle.includes('n') ? 0 : handle.includes('s') ? box.height : box.height / 2)
  }
}

interface Props {
  elements: readonly SceneElement[]
  camera: Camera
  locked: boolean
}

/** The handle whose cursor fits a rotated one. They're listed clockwise. */
const turned = (handle: Handle, rotation: number): Handle =>
  handles[(handles.indexOf(handle) + Math.round(rotation / 45)) % handles.length]!

interface HandlesProps {
  box: Bounds
  rotation: number
  cornersOnly?: boolean
  /** Leaves out the corners instead of the sides of a small box, such as a line of text. */
  prefersSides?: boolean
  /** Draws the sides as bars, because on an image they crop instead of resizing. */
  hasBars?: boolean
}

export function ResizeHandles({ box, rotation, prefersSides = false, cornersOnly = false, hasBars = false }: HandlesProps) {
  return handles.map((handle) => {
    const horizontal = handle === 'n' || handle === 's'
    const vertical = handle === 'e' || handle === 'w'
    if ((horizontal || vertical) && cornersOnly) return null
    // Side handles would cover the corners of a very small box.
    const isTight = (size: number) => size < (prefersSides ? handleSize * 2.5 : 40)
    if (!prefersSides && ((horizontal && isTight(box.width)) || (vertical && isTight(box.height)))) return null
    if (prefersSides && !horizontal && !vertical && (isTight(box.width) || isTight(box.height))) return null
    const { x, y } = handlePosition(box, handle)
    const [width, height] = !hasBars || horizontal === vertical ? [handleSize, handleSize] : horizontal ? [24, 6] : [6, 24]
    return (
      <rect
        key={handle}
        className={`handle handle-${turned(handle, rotation)}`}
        data-handle={handle}
        x={x - width / 2}
        y={y - height / 2}
        width={width}
        height={height}
        rx={Math.min(width, height) === 6 ? 3 : 2}
      >
        {width !== height && <title>Drag to crop, or to bring back what was cropped</title>}
      </rect>
    )
  })
}

const rotateDistance = 26
const connectDistance = 22

/** Drawn in screen units so outlines and handles stay the same size at any zoom. */
export function SelectionOverlay({ elements, camera, locked }: Props) {
  // One element gets a box that turns with it. Several share an upright one.
  const only = elements.length === 1 ? elements[0] : undefined
  const bounds = only ?? unionBounds(elements.map(boundsOf))
  if (!bounds) return null
  const box = toScreen(camera, bounds)
  const rotation = only?.rotation ?? 0
  const centre = centreOf(box)
  const bottom = box.y + box.height
  const hasSection = elements.some((e) => e.kind === 'section')
  const canResize = !locked && elements.every((e) => e.format === 'free')
  return (
    <g className="selection" transform={rotation ? `rotate(${rotation} ${centre.x} ${centre.y})` : undefined}>
      {elements.length > 1 &&
        elements.map((element) => {
          const own = toScreen(camera, element)
          const { x, y } = centreOf(own)
          return <rect key={element.id} className="outline" {...own} transform={`rotate(${element.rotation} ${x} ${y})`} />
        })}
      <rect className={locked ? 'outline locked' : 'outline'} data-testid="selection-box" {...box} />
      {canResize && !hasSection && (
        <>
          <path className="outline" d={`M${centre.x} ${bottom}v${rotateDistance}`} />
          <circle className="rotate-handle" data-rotate cx={centre.x} cy={bottom + rotateDistance} r={6}>
            <title>Drag to rotate. Hold Shift for steps of 15°.</title>
          </circle>
        </>
      )}
      {canResize && only && canConnect(only) && (
        <>
          {[
            [centre.x, box.y - connectDistance],
            [box.x + box.width + connectDistance, centre.y],
            // Beside the handle for turning, which is in the middle.
            [centre.x + connectDistance, bottom + connectDistance],
            [box.x - connectDistance, centre.y]
          ].map(([x, y], side) => (
            <g key={side} className="connect-handle" transform={`translate(${x} ${y})`}>
              <circle r={8} data-connect={side}>
                <title>Click to add a connected copy, or drag to place it or join another shape</title>
              </circle>
              <path d="M-3.5 0h7M0 -3.5v7" />
            </g>
          ))}
        </>
      )}
      {canResize && (
        <ResizeHandles
          box={box}
          rotation={rotation}
          prefersSides={only?.kind === 'text'}
          hasBars={only?.kind === 'image' && !only.equation}
          cornersOnly={only?.kind === 'symbol' || only?.kind === 'coverage' || !!only?.equation}
        />
      )}
    </g>
  )
}
