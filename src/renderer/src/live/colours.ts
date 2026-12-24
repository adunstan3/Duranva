/**
 * Dark enough for white letters, and told apart from the blue of one's own selection. The first four
 * differ the most, because few drawings have more people.
 */
const colours = ['#C2410C', '#6D28D9', '#15803D', '#C026D3', '#713F12', '#0E7490', '#B91C1C', '#4D7C0F']

/** The server numbers the people in each drawing, so that everyone sees the same colours. */
export const colourOf = (number: number): string => colours[number % colours.length]!

export const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase())
    .slice(0, 2)
    .join('')
