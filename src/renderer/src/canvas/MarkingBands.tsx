import type { Bounds } from '../scene/geometry'
import { bandHeight, readableOn, type Marking } from '../scene/settings'
import { fontStack } from '../text/fonts'
import { textWidth } from '../text/layout'

const font = { fontFamily: 'Arial', bold: true, italic: false }

/** The classification along the top and bottom edges of an area. */
export function MarkingBands({ marking, area }: { marking: Marking; area: Bounds }) {
  const height = bandHeight(area)
  const { x, y, width } = area
  const text = marking.text.toUpperCase()
  // Long markings shrink to fit.
  const wanted = height * 0.68
  const fontSize = Math.min(wanted, (wanted * width * 0.96) / textWidth(text, { ...font, fontSize: wanted }))
  return (
    <g className="marking" pointerEvents="none">
      {[y, y + area.height - height].map((top) => (
        <g key={top}>
          <rect x={x} y={top} width={width} height={height} fill={marking.colour} />
          <text
            x={x + width / 2}
            y={top + height / 2 + fontSize * 0.36}
            textAnchor="middle"
            fontFamily={fontStack(font.fontFamily)}
            fontWeight={700}
            fontSize={fontSize}
            fill={readableOn(marking.colour)}
          >
            {text}
          </text>
        </g>
      ))}
    </g>
  )
}
