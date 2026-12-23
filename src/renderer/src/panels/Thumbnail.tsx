import { useMemo } from 'react'
import { ShapeView } from '../canvas/ShapeView'
import { pictureTarget } from '../export/targets'
import type { Scene } from '../scene/model'

/** A small picture of a drawing. */
export function Thumbnail({ scene }: { scene: Scene }) {
  const target = useMemo(() => pictureTarget(scene, ''), [scene])
  if (!target) return <svg viewBox="0 0 16 9" aria-hidden="true" />
  const { x, y, width, height } = target.bounds
  return (
    <svg viewBox={`${x} ${y} ${width} ${height}`} aria-hidden="true">
      {target.elements.map((element) => (
        <ShapeView key={element.id} element={element} scale={target.scale} />
      ))}
    </svg>
  )
}
