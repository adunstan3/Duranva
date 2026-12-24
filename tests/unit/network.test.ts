import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { demoAddress, isNearby } from '../../src/shared/network'
import { randomId, sha256 } from '../../src/web/insecure'

it('only finds demos nearby', () => {
  expect(['10.0.0.4', '192.168.1.5', '172.16.0.1', '172.31.9.9', '127.0.0.1'].every(isNearby)).toBe(true)
  expect(['8.8.8.8', '172.32.0.1', '192.169.1.5', '10.0.0', '10.0.0.256', 'example.com', '::1', ''].some(isNearby)).toBe(false)
  expect(demoAddress(' 192.168.1.5 ')).toBe('http://192.168.1.5:4780')
  expect(demoAddress('http://10.1.2.3:5000/#/drawing/x')).toBe('http://10.1.2.3:5000')
  for (const text of ['https://10.1.2.3', 'example.com', '8.8.8.8:4780', 'file:///C:/x', 'user@example.com', '']) expect(demoAddress(text)).toBeNull()
})

it('makes the same fingerprints as the browser does', () => {
  for (const length of [0, 1, 3, 55, 56, 63, 64, 65, 119, 120, 1000, 100_003]) {
    const bytes = Uint8Array.from({ length }, (_, i) => (i * 31 + length) % 256)
    expect(Buffer.from(sha256(bytes)).toString('hex')).toBe(createHash('sha256').update(bytes).digest('hex'))
  }
  expect(randomId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})
