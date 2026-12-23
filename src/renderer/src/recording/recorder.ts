import type { DuranvaApi, RecordingType } from '../../../shared/api'

export interface RecorderState {
  /** Waiting for the first picture, which can take a few seconds. */
  readonly isStarting: boolean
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
/** How long to wait for the first picture. A window where nothing moves may not send one. */
const longestStart = 10_000
/** Less than this is a video without any pictures. */
const smallestVideo = 1000

/** Records the app's own window to a video file. Nothing is ever sent anywhere. */
export class Recorder {
  private state: RecorderState = { isStarting: false, startedAt: null, unsaved: null, error: null }
  private media: MediaRecorder | null = null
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
    if (this.media || this.state.isStarting) return
    this.set({ isStarting: true, error: null })
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: framesPerSecond }, audio: false })
      const { type, mimeType } = formats.find((format) => MediaRecorder.isTypeSupported(format.mimeType))!
      const name = await this.api.startRecording(type)
      const media = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitsPerSecond })
      // Pieces are written in order, one after another.
      let writing = Promise.resolve()
      let problem: string | null = null
      let size = 0
      media.ondataavailable = ({ data }) => {
        size += data.size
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
          void writing.then(async () => {
            this.media = null
            const error = problem && `The recording stopped early. ${problem}`
            if (size < smallestVideo) {
              await this.api.removeRecording(name).catch(() => {})
              this.set({ startedAt: null, error: error ?? 'The recording came out empty, so there is nothing to save. Please try again.' })
              await this.findUnsaved()
            } else this.set({ startedAt: null, unsaved: name, error })
            resolve()
          })
        }
      })
      this.finished = finished
      // The clock starts with the first picture. Stopping before that would leave an empty video.
      const hasStarted = new Promise<void>((resolve) => {
        media.onstart = () => resolve()
        setTimeout(resolve, longestStart)
      })
      this.media = media
      media.start(1000)
      await Promise.race([hasStarted, finished])
      if (this.media === media) this.set({ startedAt: Date.now() })
    } catch (error) {
      this.set({ error: `The recording couldn't start. ${String(error)}` })
    } finally {
      this.set({ isStarting: false })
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
