import { expect, it } from 'vitest'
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
  expect(opened).toMatchObject({ text: 'Relay\nFrequency: 225 MHz\nBackup', data: [] })
  // Only once.
  expect(parseElements([opened])).toEqual([opened])
})

it('keeps data that was hidden, without showing it', () => {
  expect(parseElements([{ ...box, showData: false }])[0]).toMatchObject({ text: 'Relay', data })
})
