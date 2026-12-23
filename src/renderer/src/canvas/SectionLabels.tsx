import { toScreen, type Camera } from '../editor/camera'
import { useEditor } from '../editor/useEditor'
import type { ElementId, SceneElement } from '../scene/model'

const height = 20
const letterWidth = 7.5

interface Props {
  sections: readonly SceneElement[]
  camera: Camera
  /** The one being renamed. */
  hidden: ElementId | null
}

/** Section names, above their top-left corner. They stay the same size at any zoom. */
export function SectionLabels({ sections, camera, hidden }: Props) {
  return sections
    .filter((section) => section.id !== hidden)
    .map(({ id, name, locked, ...bounds }) => {
      const { x, y, width } = toScreen(camera, bounds)
      const room = Math.floor(width / letterWidth)
      if (room < 3) return null
      return (
        <text
          key={id}
          className="section-label"
          data-section-label={id}
          x={x}
          y={y - height / 3}
          pointerEvents={locked ? 'none' : undefined}
        >
          {name.length > room ? `${name.slice(0, room - 1)}…` : name}
        </text>
      )
    })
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
