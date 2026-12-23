import { createContext, useContext, useSyncExternalStore } from 'react'
import type { DocumentSession, SessionState } from './session'

export const SessionContext = createContext<DocumentSession | null>(null)

export function useSession(): { session: DocumentSession; state: SessionState } {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession needs a SessionContext')
  return { session, state: useSyncExternalStore(session.subscribe, session.getState) }
}
