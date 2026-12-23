import type { SceneElement } from '../scene/model'
import { colourArt, symbolArt } from './library'

type Props = Pick<SceneElement, 'symbol' | 'x' | 'y' | 'width' | 'height' | 'stroke' | 'strokeWidth' | 'fill'>

/** Draws a library symbol in a box. The art comes from the app itself, never from a drawing file. */
export function SymbolArt({ symbol, x, y, width, height, stroke, strokeWidth, fill }: Props) {
  const art = symbolArt(symbol)
  if (!art) return <rect x={x} y={y} width={width} height={height} fill="#D9D9E0" stroke="#8A8A99" strokeDasharray="6 4" />
  const [, , artWidth, artHeight] = art.viewBox
  const scale = Math.min(width / artWidth, height / artHeight)
  return (
    <svg x={x} y={y} width={width} height={height} viewBox={art.viewBox.join(' ')} overflow="visible">
      <g
        fill="none"
        stroke={strokeWidth > 0 ? stroke : 'none'}
        // Undoes the scaling, so lines are as wide as those of other shapes.
        strokeWidth={strokeWidth / scale}
        strokeLinecap="round"
        strokeLinejoin="round"
        dangerouslySetInnerHTML={{ __html: colourArt(art.body, stroke, fill) }}
      />
    </svg>
  )
}
