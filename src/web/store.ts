/** Small files that stay in this browser, such as work that couldn't be sent yet. */
export interface StoredFile {
  readonly id: string
  readonly modified: number
  readonly data: Uint8Array
}

const names = ['drafts', 'library'] as const
type Name = (typeof names)[number]

const answerOf = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error("The browser couldn't store this."))
  })

let database: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  database ??= (() => {
    const request = indexedDB.open('duranva', 1)
    request.onupgradeneeded = () => {
      for (const name of names) request.result.createObjectStore(name, { keyPath: 'id' })
    }
    return answerOf(request)
  })()
  return database
}

const storeOf = async (name: Name, mode: IDBTransactionMode) => (await open()).transaction(name, mode).objectStore(name)

export const listStored = async (name: Name): Promise<StoredFile[]> => answerOf((await storeOf(name, 'readonly')).getAll() as IDBRequest<StoredFile[]>)
export const readStored = async (name: Name, id: string): Promise<StoredFile | undefined> => answerOf((await storeOf(name, 'readonly')).get(id) as IDBRequest<StoredFile | undefined>)
export const store = async (name: Name, id: string, data: Uint8Array): Promise<void> => void (await answerOf((await storeOf(name, 'readwrite')).put({ id, modified: Date.now(), data } satisfies StoredFile)))
export const removeStored = async (name: Name, id: string): Promise<void> => answerOf((await storeOf(name, 'readwrite')).delete(id))
