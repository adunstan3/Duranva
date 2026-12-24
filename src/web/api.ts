import type { DuranvaApi, LibraryFile } from '../shared/api'
import { maskSize } from '../shared/mask'
import { ServerClient } from '../shared/serverClient'
import { serverMethods, type ServerApi } from '../shared/sharing'
import { addCopied, rememberCopies } from './copied'
import { chooseDrawing, download, downloadAll, printPage } from './files'
import { listStored, readStored, removeStored, store } from './store'

declare const __VERSION__: string

const signInKey = 'duranva-sign-in'
const longestSearch = 120_000

const notHere = () => Promise.reject(new Error("The website can't do this. The desktop app can."))

function findSubject(pixels: Uint8Array): Promise<Uint8Array> {
  if (pixels.length !== maskSize * maskSize * 4) return Promise.reject(new Error('Invalid picture'))
  return new Promise<Uint8Array>((resolve, reject) => {
    const worker = new Worker(new URL('./subjectWorker.ts', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => finish(() => reject(new Error('It took too long.'))), longestSearch)
    // The model needs a lot of memory, so it doesn't stay loaded.
    const finish = (settle: () => void) => {
      clearTimeout(timer)
      worker.terminate()
      settle()
    }
    worker.onmessage = ({ data }: MessageEvent<{ mask?: Uint8Array; error?: string }>) => finish(() => (data.mask ? resolve(data.mask) : reject(new Error(data.error))))
    worker.onerror = () => finish(() => reject(new Error('The background remover stopped.')))
    worker.postMessage(pixels)
  })
}

/** Reads the clipboard, which the browser asks about, and hands it on as if Ctrl+V had been pressed. */
async function paste(): Promise<void> {
  const data = new DataTransfer()
  for (const item of await navigator.clipboard.read()) {
    for (const type of item.types) {
      const blob = await item.getType(type)
      if (type.startsWith('text/')) data.setData(type, await blob.text())
      else data.items.add(new File([blob], `Pasted.${type.split('/')[1]}`, { type }))
    }
  }
  await addCopied(data)
  const target = document.activeElement ?? document.body
  target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
}

/** What the interface gets from Windows in the desktop app, as far as a browser can do it. */
export function createWebApi(): DuranvaApi {
  rememberCopies()
  let onLive: (key: string, message: object) => void = () => {}
  const client = new ServerClient(location.origin, (url, init) => fetch(url, { ...init, credentials: 'omit' }), (key, message) => onLive(key, message), {
    // Until this tab is closed, so that loading the page again doesn't sign anyone out.
    read: () => sessionStorage.getItem(signInKey),
    write: (token) => (token ? sessionStorage.setItem(signInKey, token) : sessionStorage.removeItem(signInKey))
  })
  // Only these, as functions that work by themselves, just as in the desktop app.
  const server = Object.fromEntries(
    serverMethods.map((method) => [method, (client[method] as (...args: unknown[]) => unknown).bind(client)])
  ) as unknown as ServerApi
  const nothing = async () => {}

  return {
    isWebsite: true,
    demo: null,
    agents: null,
    server,
    onLive: (listener) => void (onLive = listener),
    getVersion: async () => __VERSION__,
    // Whoever sees this page is on a network with a server.
    isOnline: async () => true,
    paste,

    listFiles: async () => ({ recent: [], drafts: (await listStored('drafts')).map(({ id, modified }) => ({ id, modified })).sort((a, b) => b.modified - a.modified) }),
    openFile: async () => {
      const file = await chooseDrawing()
      if (!file) return { status: 'cancelled' }
      return { status: 'opened', file: { path: file.name, name: file.name.replace(/\.drva$/i, ''), modified: file.lastModified }, data: new Uint8Array(await file.arrayBuffer()) }
    },
    saveFile: async ({ suggestedName, data }) => {
      const name = suggestedName.replace(/\.drva$/i, '')
      download(`${name}.drva`, data)
      return { status: 'saved', file: { path: name, name, modified: Date.now() } }
    },
    renameFile: notHere,
    duplicateFile: notHere,
    forgetRecent: nothing,
    readDraft: async (id) => (await readStored('drafts', id))?.data ?? null,
    writeDraft: (id, data) => store('drafts', id, data),
    removeDraft: (id) => removeStored('drafts', id),

    exportFiles: async (type, files, mark) => downloadAll(type, files, mark ?? null),
    exportPdf: (_name, html) => printPage(html),
    print: (html) => printPage(html),
    findSubject,

    getDiagnostics: async () => ({ system: `Website\n${navigator.userAgent}\n${screen.width} × ${screen.height}, scale ${devicePixelRatio}`, log: '' }),
    restartWindow: async () => location.reload(),
    // The browser can refuse, for example if nothing was clicked. Presenting works without it too.
    setFullScreen: async (on) => {
      if (on) await document.documentElement.requestFullscreen().catch(() => {})
      else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
    },
    setTitleBarColours: nothing,
    captureWindow: notHere,

    listLibrary: async (): Promise<LibraryFile[]> => (await listStored('library')).map(({ id, data }) => ({ id, data })),
    saveLibraryItem: ({ id, data }) => store('library', id, data),
    removeLibraryItem: (id) => removeStored('library', id),

    startRecording: notHere,
    writeRecording: notHere,
    listRecordings: async () => [],
    saveRecording: notHere,
    removeRecording: notHere,

    // Loading the page always gets the newest version.
    getUpdateState: async () => ({ status: 'idle' }),
    onUpdateChanged: () => () => {},
    checkForUpdates: nothing,
    installUpdate: nothing,
    installUpdateFile: nothing,
    getPreviousVersion: async () => null,
    installPreviousVersion: nothing,

    takeRequestedFile: async () => null,
    onFileRequested: () => {},
    onClosing: (_save, isSafe) => window.addEventListener('beforeunload', (event) => !isSafe() && event.preventDefault())
  }
}
