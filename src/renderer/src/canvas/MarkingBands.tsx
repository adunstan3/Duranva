import type { Bounds } from '../scene/geometry'
import { readableOn, type Marking } from '../scene/settings'
import { fontStack } from '../text/fonts'
import { markingBands, markingFont } from '../text/marking'

/** The classification along the top and bottom edges of an area. */
export function MarkingBands({ marking, area }: { marking: Marking; area: Bounds }) {
  const { text, fontSize, bands } = markingBands(marking, area)
  return (
    <g className="marking" pointerEvents="none">
      {bands.map((band) => (
        <g key={band.y}>
          <rect {...band} fill={marking.colour} />
          <text
            x={band.x + band.width / 2}
            y={band.y + band.height / 2 + fontSize * 0.36}
            textAnchor="middle"
            fontFamily={fontStack(markingFont.fontFamily)}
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
