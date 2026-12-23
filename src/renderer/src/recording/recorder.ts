import type { DuranvaApi, RecordingType } from '../../../shared/api'

export interface RecorderState {
  /** When the recording began, or null when nothing is being recorded. */
  readonly startedAt: number | null
  /** A finished recording that hasn't been saved anywhere yet. */
  readonly unsaved: string | null
  readonly error: string | null
}

const formats: readonly { type: RecordingType; mimeType: string }[] = [
  { type: 'mp4', mimeType: 'video/mp4;codecs=avc1.640028' },
  { type: 'webm', mimeType: 'video/webm;codecs=vp9' },
  { type: 'webm', mimeType: 'video/webm' }
]
const framesPerSecond = 15
const bitsPerSecond = 2_500_000
/** Stops a forgotten recording from filling the disk. */
export const longestRecording = 15 * 60_000

/** Records the app's own window to a video file. Nothing is ever sent anywhere. */
export class Recorder {
  private state: RecorderState = { startedAt: null, unsaved: null, error: null }
  private media: MediaRecorder | null = null
  private isStarting = false
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly api: DuranvaApi,
    private readonly onSaved: (message: string) => void
  ) {
    void this.findUnsaved()
  }

  readonly getState = (): RecorderState => this.state

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(changes: Partial<RecorderState>): void {
    this.state = { ...this.state, ...changes }
    for (const listener of this.listeners) listener()
  }

  /** Finds a recording left behind, such as after a crash. */
  private async findUnsaved(): Promise<void> {
    const names = await this.api.listRecordings()
    this.set({ unsaved: names.at(-1) ?? null })
  }

  async start(): Promise<void> {
    if (this.media || this.isStarting) return
    this.isStarting = true
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: framesPerSecond }, audio: false })
      const { type, mimeType } = formats.find((format) => MediaRecorder.isTypeSupported(format.mimeType))!
      const name = await this.api.startRecording(type)
      const media = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitsPerSecond })
      // Pieces are written in order, one after another.
      let writing = Promise.resolve()
      let problem: string | null = null
      media.ondataavailable = ({ data }) => {
        writing = writing
          .then(async () => this.api.writeRecording(name, new Uint8Array(await data.arrayBuffer())))
          .catch((error: unknown) => {
            problem ??= String(error)
            if (media.state !== 'inactive') media.stop()
          })
      }
      const limit = setTimeout(() => void this.stop(), longestRecording)
      const finished = new Promise<void>((resolve) => {
        media.onstop = () => {
          clearTimeout(limit)
          for (const track of stream.getTracks()) track.stop()
          // The last piece arrives just before this.
          void writing.then(() => {
            this.media = null
            this.set({ startedAt: null, unsaved: name, error: problem && `The recording stopped early. ${problem}` })
            resolve()
          })
        }
      })
      this.finished = finished
      media.start(1000)
      this.media = media
      this.set({ startedAt: Date.now(), error: null })
    } catch (error) {
      this.set({ error: `The recording couldn't start. ${String(error)}` })
    } finally {
      this.isStarting = false
    }
  }

  private finished: Promise<void> = Promise.resolve()

  /** Stops and waits until the whole video is on the disk. */
  async stop(): Promise<void> {
    if (this.media && this.media.state !== 'inactive') this.media.stop()
    await this.finished
  }

  async stopAndSave(): Promise<void> {
    await this.stop()
    await this.save()
  }

  /** Asks where to put the finished recording. It's kept if the user cancels. */
  async save(): Promise<void> {
    if (!this.state.unsaved) return
    const result = await this.api.saveRecording(this.state.unsaved)
    if (result.status === 'failed') this.set({ error: `The recording couldn't be saved. ${result.message}` })
    if (result.status !== 'done') return
    this.set({ error: null })
    this.onSaved('Recording saved.')
    await this.findUnsaved()
  }

  async discard(): Promise<void> {
    if (this.state.unsaved) await this.api.removeRecording(this.state.unsaved)
    this.set({ error: null })
    await this.findUnsaved()
  }
}
