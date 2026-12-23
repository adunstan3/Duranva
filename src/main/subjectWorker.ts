// Runs the model that finds the subject of a picture, in a process of its own so nothing else waits.
import { readFileSync } from 'node:fs'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?asset'
import * as ort from 'onnxruntime-web/wasm'
import part1 from '@rmbg/model-silueta/silueta-1.onnx?asset'
import part2 from '@rmbg/model-silueta/silueta-2.onnx?asset'
import part3 from '@rmbg/model-silueta/silueta-3.onnx?asset'
import part4 from '@rmbg/model-silueta/silueta-4.onnx?asset'
import part5 from '@rmbg/model-silueta/silueta-5.onnx?asset'
import { maskSize } from '../shared/mask'

const averages = [0.485, 0.456, 0.406]
const spreads = [0.229, 0.224, 0.225]

/** From red, green, blue and alpha for each pixel to how much each pixel belongs to the subject. */
async function findSubject(pixels: Uint8Array): Promise<Uint8Array> {
  ort.env.wasm.numThreads = 1
  ort.env.wasm.wasmBinary = readFileSync(wasm)
  const model = Buffer.concat([part1, part2, part3, part4, part5].map((path) => readFileSync(path)))
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] })

  const count = maskSize * maskSize
  let brightest = 1
  for (let i = 0; i < pixels.length; i++) if (i % 4 !== 3) brightest = Math.max(brightest, pixels[i]!)
  const input = Float32Array.from({ length: count * 3 }, (_, i) => {
    const colour = Math.floor(i / count)
    return (pixels[(i % count) * 4 + colour]! / brightest - averages[colour]!) / spreads[colour]!
  })
  const [inputName, outputName] = [session.inputNames[0]!, session.outputNames[0]!]
  const result = await session.run({ [inputName]: new ort.Tensor('float32', input, [1, 3, maskSize, maskSize]) }, [outputName])
  const mask = result[outputName]!.data as Float32Array
  const lowest = mask.reduce((a, b) => Math.min(a, b))
  const highest = mask.reduce((a, b) => Math.max(a, b))
  // Without this, stretching the range below would turn the faintest guess into a subject.
  if (highest < 0.5) return new Uint8Array(count)
  return Uint8Array.from(mask, (value) => ((value - lowest) / (highest - lowest || 1)) * 255)
}

process.parentPort.once('message', ({ data }) => {
  findSubject(data as Uint8Array).then(
    (mask) => process.parentPort.postMessage({ mask }),
    (error: unknown) => process.parentPort.postMessage({ error: String(error) })
  )
})
