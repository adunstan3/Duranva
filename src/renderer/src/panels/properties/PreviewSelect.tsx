import type { ReactNode } from 'react'
import { drawArrow } from '../../arrows/drawing'
import type { Point } from '../../scene/geometry'
import type { ArrowHead, ArrowRoute, ElementStyle, LinkType, ShapeKind } from '../../scene/model'
import { Field } from './Field'

const height = 16

/** A small arrow, drawn just like the ones on the canvas. */
function LinePreview({ width, link = 'plain', startHead = 'none', endHead = 'none' }: { width: number; link?: LinkType; startHead?: ArrowHead; endHead?: ArrowHead }) {
  const path: Point[] = [{ x: 2, y: height / 2 }, { x: width - 2, y: height / 2 }]
  const { line, heads } = drawArrow({ path, route: 'straight', link, startHead, endHead, strokeWidth: 1.2 })
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      <path d={line} />
      {heads.map(({ d, filled }) => (
        <path key={d} d={d} className={filled ? 'filled' : undefined} />
      ))}
    </svg>
  )
}

const routes: Record<ArrowRoute, string> = { straight: 'M3 13L25 3', elbow: 'M3 13H14V3H25', curved: 'M3 13C16 13 12 3 25 3' }

const strokes: Record<ElementStyle['strokeStyle'], string | undefined> = { solid: undefined, dashed: '6 4', dotted: '0 4.5' }

export const strokePreview = (stroke: ElementStyle['strokeStyle']) => (
  <svg viewBox={`0 0 28 ${height}`} width={28} height={height} aria-hidden="true">
    <path d="M2 8H26" style={{ strokeWidth: 2, strokeDasharray: strokes[stroke], strokeLinecap: stroke === 'dotted' ? 'round' : 'butt' }} />
  </svg>
)

const shapes: Record<ShapeKind, string> = {
  rectangle: 'M2 2.5H20V13.5H2Z',
  ellipse: 'M2 8A9 6 0 0 1 20 8A9 6 0 0 1 2 8Z',
  triangle: 'M11 2L20 14H2Z',
  diamond: 'M11 1.5L20 8L11 14.5L2 8Z',
  polygon: 'M6.5 2H15.5L20 8L15.5 14H6.5L2 8Z'
}

export const shapePreview = (shape: ShapeKind) => (
  <svg viewBox={`0 0 22 ${height}`} width={22} height={height} aria-hidden="true">
    <path d={shapes[shape]} />
  </svg>
)
export const linkPreview = (link: LinkType) => <LinePreview width={56} link={link} />
export const startPreview = (startHead: ArrowHead) => <LinePreview width={28} startHead={startHead} />
export const endPreview = (endHead: ArrowHead) => <LinePreview width={28} endHead={endHead} />
export const routePreview = (route: ArrowRoute) => (
  <svg viewBox={`0 0 28 ${height}`} width={28} height={height} aria-hidden="true">
    <path d={routes[route]} />
  </svg>
)

interface Props<T extends string> {
  label: string
  /** For screen readers, when the caption says too little. */
  name?: string
  value: T
  names: Readonly<Record<T, string>>
  preview: (value: T) => ReactNode
  onChange: (value: T) => void
}

/** A list that shows what each choice looks like beside its name. */
export function PreviewSelect<T extends string>({ label, name = label, value, names, preview, onChange }: Props<T>) {
  return (
    <Field label={label}>
      <select className="preview-select" aria-label={name} title={`${name}: ${names[value]}`} value={value} onChange={(event) => onChange(event.target.value as T)}>
        <button type="button">
          {preview(value)}
          <span>{names[value]}</span>
        </button>
        {(Object.entries(names) as [T, string][]).map(([key, text]) => (
          <option key={key} value={key}>
            {preview(key)}
            <span>{text}</span>
          </option>
        ))}
      </select>
    </Field>
  )
}
