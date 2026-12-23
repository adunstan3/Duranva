import { keysHint } from '../editor/commands'
import { useEditor } from '../editor/useEditor'

const button = (name: string, path: string, enabled: boolean, onClick: () => void) => (
  <button type="button" aria-label={name} title={name + keysHint(name)} disabled={!enabled} onMouseDown={(event) => event.preventDefault()} onClick={onClick}>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  </button>
)

export function UndoButtons() {
  const { editor, state } = useEditor()
  return (
    <>
      {button('Undo', 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11', state.canUndo, () => editor.undo())}
      {button('Redo', 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13', state.canRedo, () => editor.redo())}
      <span className="divider" />
    </>
  )
}
