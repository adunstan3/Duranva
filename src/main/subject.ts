import { ipcMain, utilityProcess } from 'electron'
import { channels } from '../shared/api'
import { maskSize } from '../shared/mask'
import workerPath from './subjectWorker?modulePath'

const timeLimit = 60_000

function findSubject(pixels: Uint8Array): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const worker = utilityProcess.fork(workerPath, [], { serviceName: 'Duranva background remover' })
    const timer = setTimeout(() => finish(() => reject(new Error('It took too long.'))), timeLimit)
    // The model needs a lot of memory, so it doesn't stay loaded.
    const finish = (settle: () => void) => {
      clearTimeout(timer)
      settle()
      worker.kill()
    }
    worker.once('message', ({ mask, error }: { mask?: Uint8Array; error?: string }) =>
      finish(() => (mask ? resolve(mask) : reject(new Error(error))))
    )
    worker.once('exit', (code) => finish(() => reject(new Error(`The background remover stopped (${code}).`))))
    worker.postMessage(pixels)
  })
}

export function registerSubjectHandlers(): void {
  ipcMain.handle(channels.findSubject, (_event, pixels: unknown) => {
    if (!(pixels instanceof Uint8Array) || pixels.length !== maskSize * maskSize * 4) throw new Error('Invalid picture')
    return findSubject(pixels)
  })
}
