import { useEditor } from '../editor/useEditor'
import { elementsInOrder } from '../scene/model'

export function LayersPanel() {
  const { editor, state } = useEditor()
  const elements = elementsInOrder(state.scene).reverse()
  return (
    <aside className="layers" aria-label="Layers">
      <h2>Layers</h2>
      {elements.length === 0 && <p>Nothing on the canvas yet.</p>}
      <ul>
        {elements.map((element) => (
          <li key={element.id}>
            <button
              type="button"
              aria-pressed={state.selection.includes(element.id)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                editor.setTool('select')
                if (event.shiftKey || event.ctrlKey) editor.toggleSelected(element.id)
                else editor.select([element.id])
              }}
            >
              {(element.kind === 'text' && element.text.trim().split('\n')[0]) || element.name}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  )
}
