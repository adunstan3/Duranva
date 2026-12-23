import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readNotes } from '../../src/shared/releaseNotes'

it('reads the list in the notes of a release, and nothing else', () => {
  expect(readNotes('# 1.2.3\n\n- New: tables\r\n* Faster start\nSome other words\n')).toEqual(['New: tables', 'Faster start'])
  expect(readNotes(null)).toEqual([])
  expect(readNotes('- note\n'.repeat(50))).toHaveLength(8)
})

it('has something to say about the next release', () => {
  const notes = readNotes(readFileSync('release-notes.md', 'utf8'))
  expect(notes.length).toBeGreaterThan(0)
})
