/** Something that's explained to the user. Anything else that goes wrong only says that it did. */
export class Problem extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

/** Also for things that exist but aren't shared with the user, so that nobody can find out what there is. */
export const notFound = () => new Problem(404, "This doesn't exist, or it isn't shared with you.")
export const notAllowed = (needed: string) => new Problem(403, `Only ${needed} can do this.`)
