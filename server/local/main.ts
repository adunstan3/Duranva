import { createApp } from '../app'
import { openDatabase } from '../database'
import { addMadeUpSignIn, MadeUpPeople } from './madeUpPeople'

const port = Number(process.env.DURANVA_SERVER_PORT ?? 4780)
const people = new MadeUpPeople()
const database = await openDatabase(process.env.DURANVA_SERVER_DATA)
const app = createApp({ database, people, accepted: ['UNCLASSIFIED', 'CUI'] })
addMadeUpSignIn(app, people)
// Only this computer can reach it, because anyone who can may sign in as anyone.
const address = await app.listen({ host: '127.0.0.1', port })
console.log(`The local server is at ${address}. Press Ctrl+C to stop it.`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => database.close()).then(() => process.exit(0)))
}
