/*
 * Browsers leave these out for addresses that aren't encrypted, such as that of a demo on someone
 * else's computer. The real server is encrypted, so this can go together with the demo.
 */

const rotate = (value: number, by: number) => (value >>> by) | (value << (32 - by))
const primes = Array.from({ length: 312 }, (_, i) => i).filter((n) => n > 1 && !Array.from({ length: n }, (_, i) => i).some((d) => d > 1 && n % d === 0))
const fraction = (value: number) => ((value - Math.floor(value)) * 2 ** 32) | 0
const constants = primes.slice(0, 64).map((prime) => fraction(Math.cbrt(prime)))
const beginning = primes.slice(0, 8).map((prime) => fraction(Math.sqrt(prime)))

export function sha256(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 8, Math.floor(bytes.length / 2 ** 29))
  view.setUint32(padded.length - 4, (bytes.length * 8) >>> 0)
  const hash = Int32Array.from(beginning)
  const words = new Int32Array(64)
  for (let start = 0; start < padded.length; start += 64) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) words[i] = view.getInt32(start + i * 4)
      else {
        const [early, late] = [words[i - 15]!, words[i - 2]!]
        words[i] = words[i - 16]! + words[i - 7]! + (rotate(early, 7) ^ rotate(early, 18) ^ (early >>> 3)) + (rotate(late, 17) ^ rotate(late, 19) ^ (late >>> 10))
      }
    }
    let [a, b, c, d, e, f, g, h] = hash as unknown as [number, number, number, number, number, number, number, number]
    for (let i = 0; i < 64; i++) {
      const first = (h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + constants[i]! + words[i]!) | 0
      const second = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0
      ;[h, g, f, e, d, c, b, a] = [g, f, e, (d + first) | 0, c, b, a, (first + second) | 0]
    }
    for (const [i, value] of [a, b, c, d, e, f, g, h].entries()) hash[i] = hash[i]! + value
  }
  const result = new Uint8Array(32)
  for (const [i, value] of hash.entries()) new DataView(result.buffer).setInt32(i * 4, value)
  return result
}

export function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  return [...bytes].map((byte, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + byte.toString(16).padStart(2, '0')).join('')
}

export function fillGaps(): void {
  if (isSecureContext) return
  Object.defineProperty(crypto, 'randomUUID', { value: randomId })
  Object.defineProperty(crypto, 'subtle', { value: { digest: async (_name: 'SHA-256', bytes: Uint8Array) => sha256(bytes).buffer } })
}
