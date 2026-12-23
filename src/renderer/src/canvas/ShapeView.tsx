import { memo, type SVGProps } from 'react'
import { drawArrow } from '../arrows/drawing'
import { assetUrl } from '../document/assets'
import { SymbolArt } from '../library/SymbolArt'
import { fullImageBounds } from '../images/crop'
import { centreOf } from '../scene/geometry'
import { formatDistance, labelled } from '../scene/labels'
import type { SceneElement } from '../scene/model'
import type { MapScale } from '../scene/settings'
import { cornersOf, coveragePaths, isOpenLine, scaledOutline } from '../scene/outline'
import { fontStack } from '../text/fonts'
import { layoutText } from '../text/layout'
import { lineSpacing, textBaseline } from '../text/measure'
import { layoutTable } from '../text/table'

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

function Picture({ element, border }: { element: SceneElement; border: SVGProps<SVGPathElement & SVGRectElement> }) {
  const { id, asset, x, y, width, height, cornerRadius } = element
  const url = asset && assetUrl(asset)
  const frame = { x, y, width, height, rx: Math.min(cornerRadius, width / 2, height / 2) }
  const edge = element.outline && scaledOutline(element)
  const framed = (style: SVGProps<SVGPathElement & SVGRectElement>) =>
    edge ? <path {...style} d={edge} /> : <rect {...style} {...frame} />
  if (!url) return <rect {...frame} fill="#D9D9E0" stroke="#8A8A99" strokeDasharray="6 4" />
  return (
    <>
      <clipPath id={`clip-${id}`}>
        {framed({})}
      </clipPath>
      {framed({ fill: element.fill })}
      <g clipPath={`url(#clip-${id})`}>
        <image href={url} preserveAspectRatio="none" {...fullImageBounds(element)} />
      </g>
      {element.strokeWidth > 0 && framed({ ...border, fill: 'none' })}
    </>
  )
}

function Table({ element, hiddenCell }: { element: SceneElement; hiddenCell?: string }) {
  const { x, y, width, height, stroke, strokeWidth, align } = element
  const { columns, rows, cells, padding } = layoutTable(element)
  const at = (sizes: readonly number[], from: number) => sizes.slice(0, -1).map((_, i) => from + sizes.slice(0, i + 1).reduce((a, b) => a + b, 0))
  const rules = [
    ...at(columns, x).map((left) => `M${left} ${y}v${height}`),
    ...at(rows, y).map((top) => `M${x} ${top}h${width}`)
  ]
  const lineHeight = element.fontSize * lineSpacing
  return (
    <>
      <rect x={x} y={y} width={width} height={height} fill={element.fill} />
      {element.hasHeader && <rect x={x} y={y} width={width} height={rows[0]} fill={stroke} />}
      {strokeWidth > 0 && (
        <path
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={dashes(element)}
          strokeLinecap={element.strokeStyle === 'dotted' ? 'round' : undefined}
          d={`M${x} ${y}h${width}v${height}h${-width}z${rules.join('')}`}
        />
      )}
      {cells
        .filter(({ text, row, column }) => text && `${row} ${column}` !== hiddenCell)
        .map(({ row, column, box, lines, textTop, style }) => {
          const left = align === 'left' ? box.x + padding.x : align === 'center' ? box.x + box.width / 2 : box.x + box.width - padding.x
          const baseline = textBaseline(style)
          return (
            <text key={`${row} ${column}`} {...lettering(style)}>
              {lines.map((line, i) => (
                <tspan key={i} x={left} y={textTop + i * lineHeight + baseline}>
                  {line}
                </tspan>
              ))}
            </text>
          )
        })}
    </>
  )
}

function Outline({ element, hiddenCell }: { element: SceneElement; hiddenCell?: string }) {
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
    case 'image':
      return <Picture element={element} border={common} />
    case 'text':
    case 'rectangle': {
      const radius = kind === 'text' ? 0 : Math.min(element.cornerRadius, w / 2, h / 2)
      return <rect {...common} x={x} y={y} width={w} height={h} rx={radius} />
    }
    case 'table':
      return <Table element={element} hiddenCell={hiddenCell} />
    case 'symbol':
      return (
        <>
          <SymbolArt {...element} />
          <rect className="hit-area" data-export="skip" fill="transparent" x={x} y={y} width={w} height={h} />
        </>
      )
    case 'section':
      return (
        <>
          <rect {...common} x={x} y={y} width={w} height={h} />
          <rect className="section-edge" data-export="skip" x={x} y={y} width={w} height={h} vectorEffect="non-scaling-stroke" />
        </>
      )
    case 'ellipse':
      return <ellipse {...common} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} />
    case 'coverage': {
      const { edge, rings } = coveragePaths(element)
      const isFilled = element.fill !== 'transparent'
      const centre = centreOf(element)
      const spacing = 14
      return (
        <>
          {isFilled && <path d={edge} fill={element.fill} fillOpacity={0.35} />}
          {element.pattern === 'hatched' && (
            <>
              <pattern id={`hatch-${element.id}`} patternUnits="userSpaceOnUse" width={spacing} height={spacing} patternTransform="rotate(45)">
                <path d={`M0 0V${spacing}`} stroke={element.stroke} strokeWidth={3} />
              </pattern>
              <path d={edge} fill={`url(#hatch-${element.id})`} />
            </>
          )}
          <path {...common} fill="none" strokeLinejoin="round" d={edge + rings} />
          <path className="hit-area" data-export="skip" d={edge} fill="transparent" />
          <circle cx={centre.x} cy={centre.y} r={Math.max(3, element.strokeWidth * 1.5)} fill={element.stroke} />
        </>
      )
    }
    case 'note': {
      const fold = Math.min(18, w / 3, h / 3)
      const [right, bottom] = [x + w, y + h]
      return (
        <>
          <path {...common} strokeLinejoin="round" d={`M${x} ${y}H${right}V${bottom - fold}L${right - fold} ${bottom}H${x}Z`} />
          <path d={`M${right} ${bottom - fold}H${right - fold}V${bottom}Z`} fill="#000000" fillOpacity={0.18} />
        </>
      )
    }
    case 'freeform': {
      const edge = scaledOutline(element)
      if (element.equation) {
        return (
          <>
            {/* Some parts overlap, such as the pieces of a tall bracket. The gaps between letters can be clicked too. */}
            <path {...common} strokeLinejoin="round" fillRule="nonzero" d={edge} />
            <rect className="hit-area" data-export="skip" fill="transparent" x={x} y={y} width={w} height={h} />
          </>
        )
      }
      if (!isOpenLine(element)) return <path {...common} strokeLinejoin="round" fillRule="evenodd" d={edge} />
      const isFilled = element.fill !== 'transparent'
      return (
        <>
          <path className="hit-area" data-export="skip" d={edge} fill="none" stroke="transparent" strokeWidth={Math.max(12, element.strokeWidth)} />
          <path
            {...common}
            // What a line goes round can still be clicked.
            fill={isFilled ? element.fill : 'none'}
            strokeLinecap={element.strokeStyle === 'dashed' ? undefined : 'round'}
            strokeLinejoin="round"
            fillRule="evenodd"
            d={edge}
          />
        </>
      )
    }
    case 'triangle':
    case 'diamond':
    case 'polygon': {
      const points = cornersOf(element).map((point) => `${point.x},${point.y}`)
      return <polygon {...common} strokeLinejoin="round" points={points.join(' ')} />
    }
  }
}

/** Lines under or through the letters. */
const decorationOf = ({ underline, strikethrough }: SceneElement) =>
  [underline && 'underline', strikethrough && 'line-through'].filter(Boolean).join(' ') || undefined

const lettering = (element: SceneElement): SVGProps<SVGTextElement> => ({
  fill: element.textColor,
  fontFamily: fontStack(element.fontFamily),
  fontSize: element.fontSize,
  fontWeight: element.bold ? 700 : 400,
  fontStyle: element.italic ? 'italic' : undefined,
  textDecoration: decorationOf(element),
  textAnchor: element.align === 'left' ? 'start' : element.align === 'center' ? 'middle' : 'end',
  style: { whiteSpace: 'pre' }
})

/** Real SVG text, wrapped by us, so that exported files stay editable and look the same elsewhere. */
function Text({ element }: { element: SceneElement }) {
  const { box, lines, lineHeight, baseline, indent, markers } = layoutText(element)
  const { align } = element
  // Labels on coverage stay level whichever way it points.
  const level = element.kind === 'coverage' && element.rotation !== 0
  const left = box.x + indent
  const x = align === 'left' ? left : align === 'center' ? (left + box.x + box.width) / 2 : box.x + box.width
  const transform = level ? `rotate(${-element.rotation} ${box.x + box.width / 2} ${box.y + box.height / 2})` : undefined
  const shown = markers.filter((marker) => !marker.isEmpty)
  const words = (
    <text
      transform={transform}
      {...lettering(element)}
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
  if (shown.length === 0) return words
  return (
    <>
      <text transform={transform} {...lettering(element)} textAnchor="start" textDecoration={undefined}>
        {shown.map((marker) => (
          <tspan key={marker.line} x={box.x + marker.x} y={box.y + marker.line * lineHeight + baseline}>
            {marker.text}
          </tspan>
        ))}
      </text>
      {words}
    </>
  )
}

/** The distance to each ring, written across it in the direction the antenna points. */
function RangeLabels({ element, scale }: { element: SceneElement; scale: MapScale }) {
  const { x, y } = centreOf(element)
  const { rings, rotation, stroke, height, width } = element
  const fontSize = Math.max(8, element.fontSize * 0.7)
  return Array.from({ length: rings }, (_, i) => {
    const part = (i + 1) / rings
    const at = y - (height / 2) * part
    return (
      <text
        key={i}
        x={x}
        y={at + fontSize * 0.35}
        transform={rotation ? `rotate(${-rotation} ${x} ${at})` : undefined}
        textAnchor="middle"
        fontFamily={fontStack(element.fontFamily)}
        fontSize={fontSize}
        fill={stroke}
        stroke="#FFFFFF"
        strokeWidth={fontSize / 3}
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        {formatDistance((width / 2) * part, scale)}
      </text>
    )
  })
}

interface Props {
  element: SceneElement
  hideText?: boolean
  /** The row and column of a table cell being typed in. */
  hiddenCell?: string
  /** Locked elements let clicks through to whatever is behind them. */
  locked?: boolean
  /** Needed to show real distances. */
  scale?: MapScale | null
}

export const ShapeView = memo(function ShapeView({ element, hideText, hiddenCell, locked, scale = null }: Props) {
  const drawn = labelled(element, { scale })
  const { rotation } = element
  const { x, y } = centreOf(element)
  return (
    <g
      data-element-id={element.id}
      opacity={element.opacity}
      transform={rotation ? `rotate(${rotation} ${x} ${y})` : undefined}
      pointerEvents={locked ? 'none' : undefined}
    >
      <Outline element={element} hiddenCell={hiddenCell} />
      {drawn.text && !hideText && <Text element={drawn} />}
      {element.kind === 'coverage' && element.showDistance && scale && <RangeLabels element={element} scale={scale} />}
    </g>
  )
})
