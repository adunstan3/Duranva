/** Dark enough for white letters, and told apart from the blue of one's own selection. */
const colours = ['#C2410C', '#7E22CE', '#0F766E', '#BE185D', '#4D7C0F', '#B45309', '#4338CA', '#B91C1C']

/** Always the same for one person, on every computer. */
export const colourOf = (person: string): string => colours[[...person].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) % colours.length]!

export const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase())
    .slice(0, 2)
    .join('')
