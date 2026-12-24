import { join } from 'node:path'
import { isNearby } from '../../src/shared/network'
import { createApp } from '../app'
import { Comments } from '../comments'
import { openDatabase } from '../database'
import { Drawings } from '../drawings'
import { Problem } from '../problem'
import { addMadeUpSignIn, MadeUpPeople } from './madeUpPeople'
import { addModels } from './models'
import { addSamples, sampleMarkings } from './samples/seed'

const port = Number(process.env.DURANVA_SERVER_PORT ?? 4780)
/** What else this computer is called, if others on the network may join. */
const names = (process.env.DURANVA_SERVER_NAMES ?? '').split(',').filter(Boolean)
const accepted = process.env.DURANVA_SERVER_ACCEPTED?.split(',') ?? ['UNCLASSIFIED', 'CUI']
/** The samples show every classification, which no real server would take. */
const kept = process.env.DURANVA_SERVER_SAMPLES ? sampleMarkings : []
const people = new MadeUpPeople()
const database = await openDatabase(process.env.DURANVA_SERVER_DATA)
if (process.env.DURANVA_SERVER_SAMPLES) {
  const drawings = new Drawings(database, people, [...accepted, ...kept])
  await addSamples(database, drawings, new Comments(database, drawings))
}
const app = createApp({ database, people, accepted, kept, website: join(import.meta.dirname, '../website') })
// Stops another website from pretending to be this address, because nobody has to give a password here.
app.addHook('onRequest', async ({ hostname, ip }) => {
  if (!['127.0.0.1', 'localhost', ...names].includes(hostname) || !isNearby(ip)) throw new Problem(403, 'Only this computer can use a local server.')
})
addMadeUpSignIn(app, people)
if (process.env.DURANVA_SERVER_MODELS) addModels(app, process.env.DURANVA_SERVER_MODELS)
// Only this computer can reach it unless asked otherwise, because anyone who can may sign in as anyone.
const address = await app.listen({ host: process.env.DURANVA_SERVER_HOST ?? '127.0.0.1', port })
console.log(`The local server is at ${address}. Open it in a browser for the website. Press Ctrl+C to stop it.`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => database.close()).then(() => process.exit(0)))
}
