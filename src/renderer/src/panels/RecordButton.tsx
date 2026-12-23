import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Recorder } from '../recording/recorder'

const clock = (milliseconds: number) => {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function RecordButton({ recorder }: { recorder: Recorder }) {
  const { isStarting, startedAt } = useSyncExternalStore(recorder.subscribe, recorder.getState)
  const [now, setNow] = useState(0)

  useEffect(() => {
    if (startedAt === null) return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [startedAt])

  if (startedAt === null) {
    return (
      <button
        type="button"
        className="record"
        title="Record a video of the Duranva window, to show someone a problem"
        disabled={isStarting}
        onClick={() => void recorder.start()}
      >
        {isStarting ? 'Starting…' : 'Record'}
      </button>
    )
  }
  return (
    <button type="button" className="record recording" aria-label="Stop recording" onClick={() => void recorder.stopAndSave()}>
      Stop recording {clock(now - startedAt)}
    </button>
  )
}

/** Shown while a finished recording hasn't been saved. */
export function RecordingNotice({ recorder }: { recorder: Recorder }) {
  const { startedAt, unsaved, error } = useSyncExternalStore(recorder.subscribe, recorder.getState)
  if (startedAt !== null || (!unsaved && !error)) return null
  return (
    <div className="notice" role="alert" aria-label="Recording">
      <span>{error ?? "You have a recording that isn't saved yet."}</span>
      {unsaved && (
        <>
          <button type="button" onClick={() => void recorder.save()}>
            Save video…
          </button>
          <button type="button" onClick={() => void recorder.discard()}>
            Delete
          </button>
        </>
      )}
      {!unsaved && (
        <button type="button" onClick={() => void recorder.discard()}>
          Dismiss
        </button>
      )}
    </div>
  )
}
