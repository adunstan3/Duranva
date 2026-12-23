import { memo } from 'react'
import type { SceneElement } from '../scene/model'

export const ShapeView = memo(function ShapeView({ element }: { element: SceneElement }) {
  const { kind, x, y, width: w, height: h } = element
  const common = {
    'data-element-id': element.id,
    fill: element.fill,
    stroke: element.stroke,
    strokeWidth: element.strokeWidth,
    opacity: element.opacity
  }
  switch (kind) {
    case 'rectangle':
      return <rect {...common} x={x} y={y} width={w} height={h} />
    case 'ellipse':
      return <ellipse {...common} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} />
    case 'triangle':
      return <polygon {...common} strokeLinejoin="round" points={`${x + w / 2},${y} ${x + w},${y + h} ${x},${y + h}`} />
    case 'diamond':
      return (
        <polygon
          {...common}
          strokeLinejoin="round"
          points={`${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`}
        />
      )
  }
})
