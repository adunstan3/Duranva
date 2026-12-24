import { useState } from 'react'
import { useEditor } from '../editor/useEditor'
import { workElements, workPrefix, workScene, workTemplates, type WorkTemplate } from '../library/workTemplates'
import { symbolType } from './symbolType'
import { Thumbnail } from './Thumbnail'

function WorkTile({ template }: { template: WorkTemplate }) {
  const { editor } = useEditor()
  const [scene] = useState(() => workScene(template))
  const { id, name } = template
  return (
    <div className="own-tile">
      <button
        type="button"
        className="tile"
        aria-label={name}
        title={`${name}. Click to add, or drag it to the canvas. Double-click the words to change them.`}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData(symbolType, workPrefix + id)
        }}
        onClick={() => editor.addCopies(workElements(template), undefined, false)}
      >
        <Thumbnail scene={scene} />
        <span>{name}</span>
      </button>
    </div>
  )
}

/** Common diagrams for planning and software, to start from. */
export function WorkTemplates({ matches }: { matches: (text: string) => boolean }) {
  const shown = workTemplates.filter(({ name, keywords }) => matches(`${name} ${keywords} templates diagram`))
  if (shown.length === 0) return null
  return (
    <details open>
      <summary>Templates</summary>
      <div className="own-tiles full-names">
        {shown.map((template) => (
          <WorkTile key={template.id} template={template} />
        ))}
      </div>
    </details>
  )
}
