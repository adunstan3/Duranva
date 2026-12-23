import { toScreen, type Camera } from '../editor/camera'
import { centreOf, type Bounds } from '../scene/geometry'

/** Shows that something being drawn or resized is exactly as wide as it is high. */
export function SquareMark({ box, rotation, camera }: { box: Bounds; rotation: number; camera: Camera }) {
  const { x, y, width, height } = toScreen(camera, box)
  const centre = centreOf({ x, y, width, height })
  return (
    <g className="square-mark" data-testid="square-mark">
      <path transform={`rotate(${rotation} ${centre.x} ${centre.y})`} d={`M${x} ${y}l${width} ${height}M${x + width} ${y}l${-width} ${height}`} />
      <rect x={centre.x - 17} y={centre.y - 11} width={34} height={22} rx={6} />
      <text x={centre.x} y={centre.y}>
        1:1
      </text>
    </g>
  )
}
