import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Recorder } from '../../src/renderer/src/recording/recorder'
import type { DuranvaApi } from '../../src/shared/api'

/** Stands in for the browser's recorder, which only starts once the first picture is ready. */
class FakeMedia {
  static latest: FakeMedia
  static isTypeSupported = () => true
  state = 'inactive'
  onstart?: () => void
  onstop?: () => void
  ondataavailable?: (event: { data: Blob }) => void
  constructor() {
    FakeMedia.latest = this
  }
  start() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    this.onstop?.()
  }
  send(size: number) {
    this.ondataavailable?.({ data: new Blob([new Uint8Array(size)]) })
  }
}

let files: string[]
let recorder: Recorder
beforeEach(() => {
  files = []
  vi.stubGlobal('MediaRecorder', FakeMedia)
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: async () => ({ getTracks: () => [] }) } })
  const api = {
    listRecordings: async () => files,
    startRecording: async () => (files.push('video'), 'video'),
    writeRecording: async () => {},
    removeRecording: async () => void (files = [])
  } as unknown as DuranvaApi
  recorder = new Recorder(api, () => {})
})
afterEach(() => vi.unstubAllGlobals())

it('starts the clock with the first picture, not before', async () => {
  const starting = recorder.start()
  await vi.waitFor(() => expect(files).toEqual(['video']))
  await vi.waitFor(() => expect(FakeMedia.latest.state).toBe('recording'))
  expect(recorder.getState()).toMatchObject({ isStarting: true, startedAt: null })
  FakeMedia.latest.onstart!()
  await starting
  expect(recorder.getState()).toMatchObject({ isStarting: false, startedAt: expect.any(Number) as number })
  FakeMedia.latest.send(5000)
  await recorder.stop()
  expect(recorder.getState()).toMatchObject({ startedAt: null, unsaved: 'video', error: null })
})

it('says so when a video came out empty, and never offers to save it', async () => {
  const starting = recorder.start()
  await vi.waitFor(() => expect(files).toEqual(['video']))
  await vi.waitFor(() => expect(FakeMedia.latest.state).toBe('recording'))
  await recorder.stop()
  await starting
  expect(recorder.getState()).toMatchObject({ isStarting: false, startedAt: null, unsaved: null })
  expect(recorder.getState().error).toContain('came out empty')
  expect(files).toEqual([])
})
