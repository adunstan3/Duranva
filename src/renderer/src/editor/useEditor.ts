import { createContext, useContext, useSyncExternalStore } from 'react'
import { Editor, type EditorState } from './editor'

export const EditorContext = createContext<Editor | null>(null)

export function useEditor(): { editor: Editor; state: EditorState } {
  const editor = useContext(EditorContext)
  if (!editor) throw new Error('useEditor needs an EditorContext')
  return { editor, state: useSyncExternalStore(editor.subscribe, editor.getState) }
}
