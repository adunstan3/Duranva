import { useLayoutEffect, useRef } from 'react'
import { toScreen, type Camera } from '../editor/camera'
import { titleHeight, titleLetterWidth, type FindState } from '../editor/editor'
import { findMarks } from '../editor/findMarks'
import { useEditor } from '../editor/useEditor'
import type { ElementId, SceneElement } from '../scene/model'

interface Props {
  sections: readonly SceneElement[]
  camera: Camera
  /** The one being renamed. */
  hidden: ElementId | null
  /** Marks what was found in the names. */
  find: FindState | null
}

/** Section names, above their top-left corner. They stay the same size at any zoom. */
export function SectionLabels({ sections, camera, hidden, find }: Props) {
  return sections
    .filter((section) => section.id !== hidden)
    .map((section) => {
      const { id, name, locked } = section
      const { x, y, width } = toScreen(camera, section)
      const room = Math.floor(width / titleLetterWidth)
      if (room < 3) return null
      const shown = name.length > room ? `${name.slice(0, room - 1)}…` : name
      const marks = find ? findMarks(section, find.query, find, null).filter((mark) => mark.inTitle) : []
      return (
        <g key={id}>
          <text className="section-label" data-section-label={id} x={x} y={y - titleHeight / 3} pointerEvents={locked ? 'none' : undefined}>
            {shown}
          </text>
          {marks.map(({ index, inTitle }) => (
            <TitleMark
              key={index}
              text={shown}
              // What's cut off is marked at the dots.
              start={Math.min(inTitle!.start, shown.length - 1)}
              end={Math.min(inTitle!.end, shown.length)}
              x={x}
              y={y - titleHeight}
              isCurrent={find!.current?.id === id && find!.current.index === index}
            />
          ))}
        </g>
      )
    })
}

interface TitleMarkProps {
  text: string
  start: number
  end: number
  x: number
  y: number
  isCurrent: boolean
}

function TitleMark({ text, start, end, x, y, isCurrent }: TitleMarkProps) {
  const root = useRef<SVGRectElement>(null)
  // Only the browser knows how wide the letters of the interface are.
  useLayoutEffect(() => {
    const mark = root.current!
    const label = mark.parentNode!.querySelector('text')!
    const before = start > 0 ? label.getSubStringLength(0, start) : 0
    mark.setAttribute('x', String(x + before))
    mark.setAttribute('width', String(label.getSubStringLength(start, end - start)))
  }, [text, start, end, x])
  return <rect ref={root} className={isCurrent ? 'found current' : 'found'} pointerEvents="none" rx={2} y={y} height={titleHeight - 1} />
}

export function SectionNameField({ section, camera, onDone }: { section: SceneElement; camera: Camera; onDone: () => void }) {
  const { editor } = useEditor()
  const { x, y } = toScreen(camera, section)
  return (
    <input
      autoFocus
      className="section-name"
      aria-label="Section name"
      defaultValue={section.name}
      style={{ transform: `translate(${x}px, ${y - 28}px)` }}
      onFocus={(event) => event.target.select()}
      onBlur={(event) => {
        editor.rename(section.id, event.target.value)
        onDone()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.currentTarget.value = section.name
        if (event.key === 'Escape' || event.key === 'Enter') event.currentTarget.blur()
      }}
    />
  )
}
