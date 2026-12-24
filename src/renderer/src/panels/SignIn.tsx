import { useState } from 'react'
import { refreshServer, useServer } from '../document/server'
import { useSession } from '../document/useSession'

/** For now, only a local server with made-up people. */
export function SignIn() {
  const server = useServer()
  const { session } = useSession()
  const [problem, setProblem] = useState<string | null>(null)
  if (server.status === 'unreachable') {
    return (
      <div className="sign-in">
        <p>The server can&apos;t be reached.{!window.duranva.isWebsite && ' Everything on this computer still works.'}</p>
        <button type="button" onClick={() => void refreshServer()}>
          Try again
        </button>
      </div>
    )
  }
  if (server.status !== 'signed-out') return null
  const signIn = async (id: string) => {
    const answer = await window.duranva.server.signIn(id)
    setProblem(answer.ok ? null : answer.message)
    await refreshServer()
    session.reconnect()
  }
  return (
    <div className="sign-in">
      <p>This is a local server for trying things out. Choose who to be.</p>
      {server.people.map(({ id, name }) => (
        <button key={id} type="button" onClick={() => void signIn(id)}>
          Sign in as {name}
        </button>
      ))}
      {problem && <p role="alert">{problem}</p>}
    </div>
  )
}
