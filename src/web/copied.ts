import { copiedType, markingType, picturesType } from '../shared/clipboard'

/**
 * Browsers only show a page its own kinds of data when someone presses Ctrl+V, not for Paste in a menu.
 * So the tabs of this website ask each other what was copied last. It's only kept in memory.
 */
interface Copied {
  readonly time: number
  readonly text: string
  readonly elements: string
  readonly pictures: string
  readonly marking: string
}

const patience = 150
const channel = new BroadcastChannel('duranva-copied')
let latest: Copied | null = null

const isCopied = (value: unknown): value is Copied => {
  const { time, text, elements, pictures, marking } = (value ?? {}) as Record<string, unknown>
  return typeof time === 'number' && [text, elements, pictures, marking].every((each) => typeof each === 'string')
}
const isSameText = (a: string, b: string) => a.replace(/\r\n?/g, '\n') === b.replace(/\r\n?/g, '\n')

export function rememberCopies(): void {
  // After the drawing has filled it in.
  const onCopy = ({ clipboardData }: ClipboardEvent) => {
    const elements = clipboardData?.getData(copiedType)
    if (!clipboardData || !elements) return
    const [text, pictures, marking] = ['text/plain', picturesType, markingType].map((type) => clipboardData.getData(type)) as [string, string, string]
    latest = { time: Date.now(), text, elements, pictures, marking }
  }
  window.addEventListener('copy', onCopy)
  window.addEventListener('cut', onCopy)
  channel.onmessage = ({ data }: MessageEvent<unknown>) => {
    if (data === 'what was copied?') {
      if (latest) channel.postMessage(latest)
    } else if (isCopied(data) && data.time > (latest?.time ?? 0)) latest = data
  }
}

/** Adds the drawing's own data to what the clipboard gave, if that's still what was copied last. */
export async function addCopied(data: DataTransfer): Promise<void> {
  channel.postMessage('what was copied?')
  await new Promise((resolve) => setTimeout(resolve, patience))
  if (!latest || data.files.length > 0 || !isSameText(latest.text, data.getData('text/plain'))) return
  data.setData(copiedType, latest.elements)
  if (latest.pictures) data.setData(picturesType, latest.pictures)
  if (latest.marking) data.setData(markingType, latest.marking)
}
