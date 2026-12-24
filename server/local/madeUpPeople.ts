import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import type { People, Person } from '../people'
import { Problem } from '../problem'

/** For tests and demos. Nothing outside this folder may import it, so that it can't end up on the real server. */
export const madeUpPeople: readonly Person[] = ['Alice Archer', 'Bob Baker', 'Carol Carter', 'Dave Dixon', 'Erin Ellis', 'Frank Foster'].map((name) => {
  const id = name.split(' ')[0]!.toLowerCase()
  return { id, name, email: `${id}@example.com` }
})

export class MadeUpPeople implements People {
  private readonly signedIn = new Map<string, Person>()

  /** No password: whoever can reach a local server can be anyone. */
  signIn(id: string): string | null {
    const person = madeUpPeople.find((each) => each.id === id)
    if (!person) return null
    const token = randomUUID()
    this.signedIn.set(token, person)
    return token
  }

  async identify(token: string): Promise<Person | null> {
    return this.signedIn.get(token) ?? null
  }

  async find(id: string): Promise<Person | null> {
    return madeUpPeople.find((each) => each.id === id) ?? null
  }

  async search(text: string): Promise<Person[]> {
    const wanted = text.toLowerCase()
    return madeUpPeople.filter(({ name, email }) => `${name} ${email}`.toLowerCase().includes(wanted))
  }
}

export function addMadeUpSignIn(app: FastifyInstance, people: MadeUpPeople): void {
  app.get('/local/people', async () => madeUpPeople)
  app.post('/local/sign-in', async ({ body }) => {
    const token = people.signIn(String((body as { id?: unknown } | null)?.id))
    if (!token) throw new Problem(400, 'Choose one of the made-up people.')
    return { token }
  })
}
