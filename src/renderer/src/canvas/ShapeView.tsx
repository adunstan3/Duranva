import { memo } from 'react'
import { drawArrow } from '../arrows/drawing'
import type { SceneElement } from '../scene/model'
import { cornersOf } from '../scene/outline'
import { fontStack } from '../text/fonts'
import { layoutText } from '../text/layout'

function dashes({ strokeStyle, strokeWidth }: SceneElement): string | undefined {
  if (strokeStyle === 'dashed') return `${strokeWidth * 4} ${strokeWidth * 3}`
  // Zero-length dashes with round caps draw as dots.
  if (strokeStyle === 'dotted') return `0 ${strokeWidth * 2}`
  return undefined
}

function Arrow({ element }: { element: SceneElement }) {
  const { line, hitArea, heads } = drawArrow(element)
  const { stroke, strokeWidth } = element
  return (
    <g fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
      <path
        className="hit-area"
        data-export="skip"
        d={hitArea}
        stroke="transparent"
        strokeWidth={Math.max(16, strokeWidth)}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={line}
        strokeDasharray={dashes(element)}
        strokeLinecap={element.strokeStyle === 'dotted' ? 'round' : undefined}
      />
      {heads.map(({ d, filled }) => (
        <path key={d} d={d} strokeLinecap="round" {...(filled && { fill: stroke, stroke: 'none' })} />
      ))}
    </g>
  )
}

function Outline({ element }: { element: SceneElement }) {
  const { kind, x, y, width: w, height: h } = element
  const common = {
    fill: element.fill,
    stroke: element.strokeWidth > 0 ? element.stroke : 'none',
    strokeWidth: element.strokeWidth,
    strokeDasharray: dashes(element),
    strokeLinecap: element.strokeStyle === 'dotted' ? ('round' as const) : undefined
  }
  switch (kind) {
    case 'group':
      return null
    case 'arrow':
      return <Arrow element={element} />
    case 'text':
    case 'rectangle': {
      const radius = kind === 'text' ? 0 : Math.min(element.cornerRadius, w / 2, h / 2)
      return <rect {...common} x={x} y={y} width={w} height={h} rx={radius} />
    }
    case 'ellipse':
      return <ellipse {...common} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} />
    case 'triangle':
    case 'diamond':
    case 'polygon': {
      const points = cornersOf(element).map((point) => `${point.x},${point.y}`)
      return <polygon {...common} strokeLinejoin="round" points={points.join(' ')} />
    }
  }
}

/** Real SVG text, wrapped by us, so that exported files stay editable and look the same elsewhere. */
function Text({ element }: { element: SceneElement }) {
  const { box, lines, lineHeight, baseline } = layoutText(element)
  const { align } = element
  const x = align === 'left' ? box.x : align === 'center' ? box.x + box.width / 2 : box.x + box.width
  return (
    <text
      fill={element.textColor}
      fontFamily={fontStack(element.fontFamily)}
      fontSize={element.fontSize}
      fontWeight={element.bold ? 700 : 400}
      fontStyle={element.italic ? 'italic' : undefined}
      textDecoration={element.underline ? 'underline' : undefined}
      textAnchor={align === 'left' ? 'start' : align === 'center' ? 'middle' : 'end'}
      style={{ whiteSpace: 'pre' }}
      // A pale edge keeps labels readable on top of their arrow.
      {...(element.kind === 'arrow' && {
        stroke: '#FFFFFF',
        strokeWidth: element.fontSize / 3,
        strokeLinejoin: 'round',
        paintOrder: 'stroke'
      })}
    >
      {lines.map((line, index) => (
        <tspan key={index} x={x} y={box.y + index * lineHeight + baseline}>
          {line}
        </tspan>
      ))}
    </text>
  )
}

interface Props {
  element: SceneElement
  hideText?: boolean
  /** Locked elements let clicks through to whatever is behind them. */
  locked?: boolean
}

export const ShapeView = memo(function ShapeView({ element, hideText, locked }: Props) {
  return (
    <g data-element-id={element.id} opacity={element.opacity} pointerEvents={locked ? 'none' : undefined}>
      <Outline element={element} />
      {element.text && !hideText && <Text element={element} />}
    </g>
  )
})
