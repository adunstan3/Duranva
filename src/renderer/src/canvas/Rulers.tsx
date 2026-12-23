import { rulerStep, type Camera, type Size } from '../editor/camera'
import type { Bounds } from '../scene/geometry'

const rulerThickness = 20

interface Props {
  camera: Camera
  view: Size
  /** Shaded on both rulers. */
  selection: Bounds | null
}

export function Rulers({ camera, view, selection }: Props) {
  const step = rulerStep(camera.zoom)
  const ruler = (axis: 'x' | 'y') => {
    const length = axis === 'x' ? view.width : view.height
    const minor = step / 5
    const first = Math.floor(camera[axis] / minor)
    const count = Math.ceil(length / camera.zoom / minor) + 1
    const ticks = Array.from({ length: count }, (_, i) => first + i).map((index) => ({
      value: index * minor,
      at: (index * minor - camera[axis]) * camera.zoom,
      isMajor: index % 5 === 0
    }))
    const line = (at: number, size: number) =>
      axis === 'x' ? `M${at} ${rulerThickness}v${-size}` : `M${rulerThickness} ${at}h${-size}`
    const size = selection && (axis === 'x' ? selection.width : selection.height) * camera.zoom
    const start = selection && (selection[axis] - camera[axis]) * camera.zoom
    return (
      <svg className={`ruler ruler-${axis}`} aria-hidden="true">
        {selection && (
          <rect
            className="ruler-selection"
            {...(axis === 'x'
              ? { x: start!, y: 0, width: size!, height: rulerThickness }
              : { x: 0, y: start!, width: rulerThickness, height: size! })}
          />
        )}
        <path d={ticks.map(({ at, isMajor }) => line(at, isMajor ? 10 : 4)).join('')} />
        {ticks
          .filter(({ isMajor }) => isMajor)
          .map(({ value, at }) => (
            <text
              key={value}
              transform={axis === 'x' ? `translate(${at + 3} 9)` : `translate(9 ${at - 3}) rotate(-90)`}
            >
              {Number(value.toPrecision(12))}
            </text>
          ))}
      </svg>
    )
  }
  return (
    <div className="rulers" data-testid="rulers">
      {ruler('x')}
      {ruler('y')}
      <span className="ruler-corner" />
    </div>
  )
}
