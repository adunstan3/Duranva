import { shortcutOf, allCommands } from '../editor/commands'

/** Things that are easy to miss. {Name of a command} becomes its keys, which people can change. */
export const tips: readonly string[] = [
  'Tools has “Add or update legend”, which builds a key from the symbols in your drawing. In a section, it covers only that section.',
  'The library has templates for Gantt charts, flowcharts, sequence diagrams and more, above the joke ones.',
  'Drawings can go to LaTeX and back. Export as TikZ, or paste TikZ code into a drawing to get shapes you can edit.',
  'Press {Search for anything} in a drawing to find any action, object or library item by name.',
  'Double-click a section to fill the view with it. Ctrl and the arrow keys then go to the next one.',
  'Copy the look of one object with {Copy style}, and give it to others with {Paste style}.',
  'Select a shape and click a + beside it to add a connected copy. The arrow stays attached.',
  'Select a picture and choose “BG remove” to leave only the subject. “Fix cutout” brings parts back.',
  'Messy diagram? “Tidy up” in Tools lines everything up for you.',
  'Right-click something in the library to add it to your favorites.',
  'Use “Save to my library” on the right mouse button to keep a drawing of your own for next time.',
  'Layer sets show or hide groups of objects together, such as friendly, threat and terrain.',
  'Logos and page numbers can go on every page at once. Choose “Add master section” in Tools.',
  'Press {Presentation mode} to show your sections full screen, one after another.',
  'Drawings can be exported as PowerPoint slides, with shapes that stay editable.',
  'Bring in designs from Canva or PowerPoint with Import. Text and shapes stay editable.',
  'Went too far? “Version history” in Tools brings back an earlier version of your drawing.',
  'Press {Find and replace} to change a word everywhere in a drawing.',
  'Lost in a large drawing? Turn on the minimap in the View menu, or press {Fit everything} to see it all.',
  'Any keyboard shortcut can be changed, under “Keyboard shortcuts” in the Help menu.',
  'Copy cells in a spreadsheet and paste them into a drawing to get a table.',
  'Press {Add equation} in a drawing to add an equation, typed as LaTeX or built with buttons.',
  'Hold Shift or Ctrl to select several files here, then share, move or download them together.'
]

const keyed = /\{([^}]+)\}/g

/** Names of the commands that tips mention, to check that they exist. */
export const commandsInTips = tips.flatMap((tip) => [...tip.matchAll(keyed)].map((match) => match[1]!))

/** Without the ones about keys that someone has taken away. */
export function availableTips(): string[] {
  const keysOf = (label: string) => {
    const command = allCommands.find((each) => each.label === label)
    return command && shortcutOf(command)
  }
  return tips.filter((tip) => [...tip.matchAll(keyed)].every((match) => keysOf(match[1]!))).map((tip) => tip.replace(keyed, (_, label: string) => keysOf(label)!))
}
