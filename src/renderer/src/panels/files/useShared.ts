import { useCallback, useEffect, useState } from 'react'
import type { Answer, DrawingInfo, FolderInfo } from '../../../../shared/sharing'
import { refreshServer, useServer } from '../../document/server'
import { useSession } from '../../document/useSession'

interface Loaded {
  readonly person: string
  readonly drawings: readonly DrawingInfo[]
  readonly folders: readonly FolderInfo[]
}

/** The drawings and folders on the server that this person can see. */
export function useShared() {
  const server = useServer()
  const { session } = useSession()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const person = server.status === 'signed-in' ? server.person.id : null
  useEffect(() => void refreshServer(), [])

  const refresh = useCallback(async () => {
    if (!person) return
    const [drawings, folders] = await Promise.all([window.duranva.server.listDrawings(), window.duranva.server.listFolders()])
    if (drawings.ok && folders.ok) setLoaded({ person, drawings: drawings.value, folders: folders.value })
    // Also shows when the sign-in has ended or the server is gone.
    else await refreshServer()
  }, [person])
  useEffect(() => {
    void refresh()
    // Others may have shared something in the meantime.
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refresh])

  /** Whether it worked. If not, it says why. */
  const run = async (...requests: readonly (() => Promise<Answer<unknown>>)[]): Promise<boolean> => {
    let isDone = true
    for (const request of requests) {
      const answer = await request()
      if (answer.ok) continue
      session.report(new Error(answer.message))
      isDone = false
      break
    }
    await refresh()
    return isDone
  }

  const own = loaded?.person === person ? loaded : null
  return { isLoaded: own !== null, drawings: own?.drawings ?? [], folders: own?.folders ?? [], refresh, run }
}
export type SharedFiles = ReturnType<typeof useShared>
