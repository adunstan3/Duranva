import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { parseElements } from '../../src/renderer/src/scene/validate'

const data = [
  { name: 'Frequency', value: '225 MHz' },
  { name: '', value: 'Backup' },
  { name: '', value: '' }
]
const box = { ...createElement('rectangle', { x: 0, y: 0, width: 100, height: 50 }, 'Box'), text: 'Relay', data }

it('turns data that showed in an older drawing into ordinary text', () => {
  const [opened] = parseElements([{ ...box, showData: true }])
  expect(opened!.text).toBe('Relay\nFrequency: 225 MHz\nBackup')
  expect(opened).not.toHaveProperty('data')
  // Only once.
  expect(parseElements([opened])).toEqual([opened])
})

it('ignores damaged data', () => {
  for (const damaged of [null, 'x', [null], [{ name: 1 }]]) {
    expect(parseElements([{ ...box, data: damaged, showData: true }])[0]!.text).toBe('Relay')
  }
})

it('deletes hidden data from the drawing and its saved versions', () => {
  const elements = [{ ...box, showData: false }]
  const versions = [{ id: 'v', name: 'First', time: 1, elements, settings: {} }]
  const older = zipSync({ 'document.json': strToU8(JSON.stringify({ format: 'duranva', version: 1, settings: { versions }, elements })) })
  const saved = strFromU8(unzipSync(encodeDrawing(decodeDrawing(older)))['document.json']!)
  expect(saved.match(/Relay/g)).toHaveLength(2)
  expect(saved).not.toMatch(/225 MHz|Backup|Frequency/)
})
