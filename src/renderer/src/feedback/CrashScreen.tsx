import { Component, type ReactNode } from 'react'
import type { DocumentSession } from '../document/session'
import type { Editor } from '../editor/editor'
import { openFeedback } from './report'

interface Props {
  editor: Editor
  session: DocumentSession
  children: ReactNode
}

/** Shown in place of a blank window when something in the interface fails. */
export class CrashScreen extends Component<Props, { hasFailed: boolean }> {
  override state = { hasFailed: false }

  static getDerivedStateFromError() {
    return { hasFailed: true }
  }

  override componentDidCatch(): void {
    this.props.editor.openDialog(null)
    void this.props.session.flush()
  }

  override render() {
    if (!this.state.hasFailed) return this.props.children
    const { editor, session } = this.props
    const restart = () => void session.flush().finally(() => window.duranva.restartWindow())
    return (
      <main className="crash">
        <h1>Something went wrong</h1>
        <p>Duranva ran into a problem and has to start again. It saves your drawing first.</p>
        <div>
          <button type="button" className="primary" onClick={restart}>
            Start again
          </button>
          <button type="button" onClick={() => void openFeedback(editor)}>
            Report a problem…
          </button>
        </div>
      </main>
    )
  }
}
