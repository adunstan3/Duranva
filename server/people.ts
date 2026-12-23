export interface Person {
  readonly id: string
  readonly name: string
  readonly email: string
}

/** Knows who someone is and who else there is. Microsoft on the real server, made-up people on a local one. */
export interface People {
  /** Who a sign-in token belongs to, or null if it isn't valid. */
  identify(token: string): Promise<Person | null>
  find(id: string): Promise<Person | null>
  search(text: string): Promise<Person[]>
}
