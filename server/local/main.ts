import { join } from 'node:path'
import { createApp } from '../app'
import { openDatabase } from '../database'
import { Problem } from '../problem'
import { addMadeUpSignIn, MadeUpPeople } from './madeUpPeople'

const port = Number(process.env.DURANVA_SERVER_PORT ?? 4780)
const people = new MadeUpPeople()
const database = await openDatabase(process.env.DURANVA_SERVER_DATA)
const app = createApp({ database, people, accepted: ['UNCLASSIFIED', 'CUI'], website: join(import.meta.dirname, '../website') })
// Stops another website from pretending to be this address, because nobody has to give a password here.
app.addHook('onRequest', async ({ hostname }) => {
  if (!['127.0.0.1', 'localhost'].includes(hostname)) throw new Problem(403, 'Only this computer can use a local server.')
})
addMadeUpSignIn(app, people)
// Only this computer can reach it, because anyone who can may sign in as anyone.
const address = await app.listen({ host: '127.0.0.1', port })
console.log(`The local server is at ${address}. Open it in a browser for the website. Press Ctrl+C to stop it.`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => database.close()).then(() => process.exit(0)))
}
