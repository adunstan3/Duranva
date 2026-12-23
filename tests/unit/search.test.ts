import { expect, it } from 'vitest'
import { allCommands } from '../../src/renderer/src/editor/commands'
import { rank } from '../../src/renderer/src/panels/search'

it('ranks names that start with the words above looser matches', () => {
  expect(rank('bring', 'Bring to front')).toBe(0)
  expect(rank('front', 'Bring to front')).toBe(1)
  expect(rank('ring', 'Bring to front')).toBe(2)
  expect(rank('dish', 'Parabolic', 'antenna dish')).toBe(3)
  expect(rank('x', 'Bring to front')).toBeNull()
  expect(rank(' ', 'Bring to front')).toBeNull()
})

it('gives every action its own name, and no key two meanings', () => {
  const labels = allCommands.map((command) => command.label)
  expect(new Set(labels).size).toBe(labels.length)
  const keys = allCommands.flatMap(({ shortcut }) => shortcut ?? [])
  const shared = keys.filter((key, i) => keys.indexOf(key) !== i)
  // Lock and Unlock, and Hide and Show, are never both available.
  expect(shared.sort()).toEqual(['Ctrl+L', 'Ctrl+Shift+H'])
})
