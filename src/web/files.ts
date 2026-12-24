import { zipSync } from 'fflate'
import type { ExportFile, ExportResult, ExportType } from '../shared/api'
import { markedName } from '../shared/fileNames'

/** Removes characters that Windows doesn't allow in file names. */
const safeName = (name: string) =>
  // eslint-disable-next-line no-control-regex
  name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/, '') || 'Untitled'

export function download(name: string, data: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Several files go in one, because browsers ask before a page downloads more than one. */
export function downloadAll(type: ExportType, files: readonly ExportFile[], mark: string | null): ExportResult {
  const [first] = files
  if (!first) return { status: 'cancelled' }
  if (files.length === 1) {
    const name = `${markedName(safeName(first.name), mark)}.${type}`
    download(name, first.data)
    return { status: 'done', path: name }
  }
  const taken = new Set<string>()
  const entries = files.map(({ name, data }) => {
    let free = `${safeName(name)}.${type}`
    for (let i = 2; taken.has(free.toLowerCase()); i++) free = `${safeName(name)} (${i}).${type}`
    taken.add(free.toLowerCase())
    return [free, [data, { level: 0 }]] as const
  })
  const name = `${markedName('Duranva export', mark)}.zip`
  download(name, zipSync(Object.fromEntries(entries) as Parameters<typeof zipSync>[0]))
  return { status: 'done', path: name }
}

/** Null if nothing was chosen. */
export function chooseDrawing(): Promise<File | null> {
  return new Promise((resolve) => {
    const field = document.createElement('input')
    field.type = 'file'
    field.accept = '.drva'
    field.onchange = () => resolve(field.files?.[0] ?? null)
    field.oncancel = () => resolve(null)
    field.click()
  })
}

/** Opens the browser's print window, which can also save as PDF. */
export function printPage(html: string): Promise<ExportResult> {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe')
    frame.className = 'print-frame'
    // Nothing in the page can run.
    frame.setAttribute('sandbox', 'allow-same-origin allow-modals')
    frame.srcdoc = html
    frame.onload = async () => {
      const page = frame.contentWindow!
      await page.document.fonts.ready
      // Some browsers go on while their print window is open.
      page.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 1000))
      page.print()
      resolve({ status: 'done' })
    }
    document.body.append(frame)
  })
}
