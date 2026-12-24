import { useSyncExternalStore } from 'react'
import type { ServerStatus } from '../../../shared/sharing'

let status: ServerStatus = { status: 'none' }
const listeners = new Set<() => void>()

/** Whether there's a server, and who is signed in to it. */
export const getServer = () => status

export async function refreshServer(): Promise<void> {
  status = await window.duranva.server.getStatus()
  for (const listener of listeners) listener()
}

export const subscribeServer = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useServer = () => useSyncExternalStore(subscribeServer, getServer)
