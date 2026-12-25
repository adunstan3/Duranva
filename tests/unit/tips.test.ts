import { expect, it } from 'vitest'
import { allCommands } from '../../src/renderer/src/editor/commands'
import { commandsInTips, tips } from '../../src/renderer/src/panels/tips'

it('only names commands that exist', () => {
  const labels = allCommands.map(({ label }) => label)
  expect(commandsInTips.filter((label) => !labels.includes(label))).toEqual([])
  for (const label of ['Add or update legend', 'Tidy up', 'Save to my library', 'Add master section', 'Version history', 'Keyboard shortcuts']) {
    expect(labels).toContain(label)
    expect(tips.join()).toContain(`“${label}”`)
  }
})
