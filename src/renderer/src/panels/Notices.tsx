import { useSession } from '../document/useSession'

/** Problems with the open file, shown until the user deals with them. */
export function Notices() {
  const { session, state } = useSession()
  const isShared = !!state.location && 'shared' in state.location
  if (state.status === 'conflict') {
    return (
      <div className="notice" role="alert">
        <span>Someone else changed this {isShared ? 'drawing' : 'file'} after you opened it, so your changes aren&apos;t saved yet.</span>
        <button type="button" onClick={() => void session.saveAs()}>
          Save mine as a copy
        </button>
        <button type="button" onClick={() => void session.flush(true)}>
          Replace their version
        </button>
      </div>
    )
  }
  if (!state.error) {
    return state.message ? (
      <div className="notice good" role="note">
        <span>{state.message}</span>
      </div>
    ) : null
  }
  return (
    <div className="notice" role="alert">
      <span>{state.error}</span>
      {state.status === 'failed' && (
        <button type="button" onClick={() => void session.saveAs()}>
          Save somewhere else
        </button>
      )}
      <button type="button" onClick={() => session.dismissError()}>
        Dismiss
      </button>
    </div>
  )
}
