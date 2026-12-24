// Runs the model that finds the subject of a picture, in this browser. The picture isn't sent anywhere.
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import part1 from '@rmbg/model-silueta/silueta-1.onnx?url'
import part2 from '@rmbg/model-silueta/silueta-2.onnx?url'
import part3 from '@rmbg/model-silueta/silueta-3.onnx?url'
import part4 from '@rmbg/model-silueta/silueta-4.onnx?url'
import part5 from '@rmbg/model-silueta/silueta-5.onnx?url'
import { findSubject } from '../shared/findSubject'

async function load(address: string): Promise<Uint8Array> {
  const answer = await fetch(address)
  if (!answer.ok) throw new Error("The server can't be reached.")
  return new Uint8Array(await answer.arrayBuffer())
}

self.onmessage = async ({ data }: MessageEvent<Uint8Array>) => {
  try {
    const [engine, ...parts] = await Promise.all([wasm, part1, part2, part3, part4, part5].map(load))
    self.postMessage({ mask: await findSubject(data, engine!, parts) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
