import { findMarks } from '../editor/findMarks'
import type { FindState } from '../editor/editor'
import { centreOf } from '../scene/geometry'
import type { SceneElement } from '../scene/model'
import { layoutText } from '../text/layout'

interface Props {
  elements: readonly SceneElement[]
  find: FindState
}

/** Marks what was found, on top of the drawing so that nothing covers it. */
export function FindHighlights({ elements, find }: Props) {
  return elements.map((element) => {
    const marks = findMarks(element, find.query, find).filter(({ boxes }) => boxes.length > 0)
    if (marks.length === 0) return null
    const { x, y } = centreOf(element)
    // Labels on coverage stay level whichever way it points.
    const middle = element.kind === 'coverage' ? centreOf(layoutText(element).box) : null
    return (
      <g key={element.id} pointerEvents="none" transform={`rotate(${element.rotation} ${x} ${y})${middle ? ` rotate(${-element.rotation} ${middle.x} ${middle.y})` : ''}`}>
        {marks.map(({ index, boxes }) => {
          const isCurrent = find.current?.id === element.id && find.current.index === index
          return boxes.map((box, i) => <rect key={`${index} ${i}`} className={isCurrent ? 'found current' : 'found'} rx={2} vectorEffect="non-scaling-stroke" {...box} />)
        })}
      </g>
    )
  })
}
