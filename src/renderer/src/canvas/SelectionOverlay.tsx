import { toScreen, type Camera } from '../editor/camera'
import { handles, unionBounds, type Bounds, type Handle } from '../scene/geometry'
import type { SceneElement } from '../scene/model'

const handleSize = 10

function handlePosition(box: Bounds, handle: Handle): { x: number; y: number } {
  return {
    x: box.x + (handle.includes('w') ? 0 : handle.includes('e') ? box.width : box.width / 2),
    y: box.y + (handle.includes('n') ? 0 : handle.includes('s') ? box.height : box.height / 2)
  }
}

/** Drawn in screen units so outlines and handles stay the same size at any zoom. */
interface Props {
  elements: readonly SceneElement[]
  camera: Camera
  locked: boolean
}

export function SelectionOverlay({ elements, camera, locked }: Props) {
  const bounds = unionBounds(elements)
  if (!bounds) return null
  const box = toScreen(camera, bounds)
  return (
    <g className="selection">
      {elements.length > 1 &&
        elements.map((element) => <rect key={element.id} className="outline" {...toScreen(camera, element)} />)}
      <rect className={locked ? 'outline locked' : 'outline'} data-testid="selection-box" {...box} />
      {handles.map((handle) => {
        if (locked) return null
        if (elements.length === 1 && elements[0]?.kind === 'text' && (handle === 'n' || handle === 's')) return null
        // Side handles would cover the corners of a very small box.
        const horizontal = handle === 'n' || handle === 's'
        const vertical = handle === 'e' || handle === 'w'
        if ((horizontal && box.width < 40) || (vertical && box.height < 40)) return null
        const { x, y } = handlePosition(box, handle)
        return (
          <rect
            key={handle}
            className={`handle handle-${handle}`}
            data-handle={handle}
            x={x - handleSize / 2}
            y={y - handleSize / 2}
            width={handleSize}
            height={handleSize}
            rx={2}
          />
        )
      })}
    </g>
  )
}
