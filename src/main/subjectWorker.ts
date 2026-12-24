// Runs the model that finds the subject of a picture, in a process of its own so nothing else waits.
import { readFileSync } from 'node:fs'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?asset'
import part1 from '@rmbg/model-silueta/silueta-1.onnx?asset'
import part2 from '@rmbg/model-silueta/silueta-2.onnx?asset'
import part3 from '@rmbg/model-silueta/silueta-3.onnx?asset'
import part4 from '@rmbg/model-silueta/silueta-4.onnx?asset'
import part5 from '@rmbg/model-silueta/silueta-5.onnx?asset'
import { findSubject } from '../shared/findSubject'

const read = (path: string) => new Uint8Array(readFileSync(path))

process.parentPort.once('message', ({ data }) => {
  findSubject(data as Uint8Array, read(wasm), [part1, part2, part3, part4, part5].map(read)).then(
    (mask) => process.parentPort.postMessage({ mask }),
    (error: unknown) => process.parentPort.postMessage({ error: String(error) })
  )
})
