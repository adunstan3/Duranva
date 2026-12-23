import { toScreen, type Camera } from '../editor/camera'
import { centreOf, type Bounds } from '../scene/geometry'

/** Shows that something being drawn or resized is exactly as wide as it is high, or has equal sides. */
export function SquareMark({ box, rotation, proportion, camera }: { box: Bounds; rotation: number; proportion: number; camera: Camera }) {
  const isOneToOne = Math.abs(proportion - 1) < 0.001
  const labelWidth = isOneToOne ? 34 : 84
  const { x, y, width, height } = toScreen(camera, box)
  const centre = centreOf({ x, y, width, height })
  return (
    <g className="square-mark" data-testid="square-mark">
      <path transform={`rotate(${rotation} ${centre.x} ${centre.y})`} d={`M${x} ${y}l${width} ${height}M${x + width} ${y}l${-width} ${height}`} />
      <rect x={centre.x - labelWidth / 2} y={centre.y - 11} width={labelWidth} height={22} rx={6} />
      <text x={centre.x} y={centre.y}>
        {isOneToOne ? '1:1' : 'Equal sides'}
      </text>
    </g>
  )
}
