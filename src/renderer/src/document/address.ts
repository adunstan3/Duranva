import { getServer, subscribeServer } from './server'
import type { DocumentSession } from './session'

const drawingIn = (hash: string) => /^#\/drawing\/([0-9a-f-]{36})$/i.exec(hash)?.[1] ?? null

/** On the website, the address leads to the open drawing. The part after # never reaches the server's log. */
export function followAddress(session: DocumentSession): void {
  const current = () => {
    const { location } = session.getState()
    return location && 'shared' in location ? location.shared.id : null
  }
  /** What the address asked for, until someone has signed in. */
  let wanted = drawingIn(location.hash)
  const open = () => {
    if (!wanted || getServer().status !== 'signed-in') return
    const id = wanted
    wanted = null
    void session.openShared(id)
  }
  open()
  subscribeServer(open)
  let last = current()
  session.subscribe(() => {
    const id = current()
    if (id === last) return
    last = id
    if (id !== drawingIn(location.hash)) history.pushState(null, '', id ? `#/drawing/${id}` : location.pathname)
  })
  window.addEventListener('popstate', () => {
    wanted = drawingIn(location.hash)
    if (wanted === current()) wanted = null
    else if (wanted) open()
    else void session.goHome()
  })
}
