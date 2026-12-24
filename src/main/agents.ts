import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { app, dialog, ipcMain, type BrowserWindow } from 'electron'
import type { AgentAnswer, AgentFileType, AgentMessage, AgentSettings, AgentState } from '../shared/agents'
import { channels, type FileInfo } from '../shared/api'
import bridgePath from './agentBridge?modulePath'
import { freePath, printToPdf } from './export'
import { allowFile, describe, writeSafely } from './files'
import { log } from './log'

/*
 * Lets AI programs on this computer use the app, through the Model Context Protocol. It's off until
 * the user turns it on. Only programs that know the secret get in, never web pages, and nothing can
 * connect from another computer. The page does the actual work, within what the user allows.
 */

const usualPort = 47830
const largestMessage = 8 * 1024 * 1024
const timeToAnswer = 120_000
const fileTypes: readonly AgentFileType[] = ['png', 'svg', 'pdf', 'pptx', 'drva']

interface Stored extends AgentSettings {
  readonly secret: string
  /** Where it was last on. The bridge reads this. */
  readonly port: number | null
}

const settingsPath = () => join(app.getPath('userData'), 'agents.json')
let settings: Stored | null = null
let server: Server | null = null
let problem: string | null = null
const waiting = new Map<string, (answer: AgentAnswer | null) => void>()

const usualFolder = () => {
  try {
    return join(app.getPath('documents'), 'Duranva AI')
  } catch {
    return join(app.getPath('home'), 'Duranva AI')
  }
}

async function load(): Promise<Stored> {
  if (settings) return settings
  const saved = await readFile(settingsPath(), 'utf8').then((text) => (JSON.parse(text) ?? {}) as Partial<Stored>).catch((): Partial<Stored> => ({}))
  settings = {
    isOn: saved.isOn === true,
    canChange: saved.canChange !== false,
    allowsSensitive: saved.allowsSensitive === true,
    folder: typeof saved.folder === 'string' && saved.folder ? saved.folder : usualFolder(),
    secret: typeof saved.secret === 'string' && saved.secret.length >= 32 ? saved.secret : randomBytes(32).toString('hex'),
    port: null
  }
  return settings
}

async function store(changes: Partial<Stored>): Promise<Stored> {
  settings = { ...(await load()), ...changes }
  await writeSafely(settingsPath(), JSON.stringify(settings))
  return settings
}

const addressAt = (port: number) => `http://127.0.0.1:${port}/mcp`

async function stateNow(): Promise<AgentState> {
  const { isOn, canChange, allowsSensitive, folder, secret, port } = await load()
  const address = server && port ? addressAt(port) : null
  const show = (entry: object) => JSON.stringify({ mcpServers: { duranva: entry } }, null, 2)
  return {
    isOn,
    canChange,
    allowsSensitive,
    folder,
    address,
    setup: show({ command: process.execPath, args: [bridgePath, settingsPath()], env: { ELECTRON_RUN_AS_NODE: '1' } }),
    addressSetup: address && show({ type: 'http', url: address, headers: { Authorization: `Bearer ${secret}` } }),
    problem
  }
}

function isAllowed({ headers }: IncomingMessage, { secret, port }: Stored): boolean {
  // Browsers say which website asks. No website may, even one that pretends to be this address.
  if (headers.origin !== undefined || ![`127.0.0.1:${port}`, `localhost:${port}`].includes(headers.host ?? '')) return false
  const [given, wanted] = [Buffer.from(headers.authorization ?? ''), Buffer.from(`Bearer ${secret}`)]
  return given.length === wanted.length && timingSafeEqual(given, wanted)
}

async function read(request: IncomingMessage): Promise<string> {
  const parts: Buffer[] = []
  let size = 0
  for await (const part of request as AsyncIterable<Buffer>) {
    size += part.length
    if (size > largestMessage) throw new Error('This message is too large.')
    parts.push(part)
  }
  return Buffer.concat(parts).toString('utf8')
}

/** The page answers, because the drawing is there. */
function ask(window: BrowserWindow, message: AgentMessage): Promise<AgentAnswer | null> {
  return new Promise((resolve) => {
    const key = randomUUID()
    const finish = (answer: AgentAnswer | null) => {
      clearTimeout(timer)
      waiting.delete(key)
      resolve(answer)
    }
    const failed = (text: string): AgentAnswer => ({ jsonrpc: '2.0', id: message.id ?? null, error: { code: -32603, message: text } })
    const timer = setTimeout(() => finish(failed("Duranva didn't answer in time.")), timeToAnswer)
    waiting.set(key, finish)
    if (window.isDestroyed()) finish(failed('Duranva is closing.'))
    else window.webContents.send(channels.agentMessage, key, message)
  })
}

async function answer(request: IncomingMessage, response: ServerResponse, window: BrowserWindow): Promise<void> {
  const send = (status: number, body?: object) => {
    response.writeHead(status, body ? { 'content-type': 'application/json' } : {})
    response.end(body && JSON.stringify(body))
  }
  if (!isAllowed(request, await load())) return send(403, { error: 'Copy the setup from Tools, AI agents in Duranva.' })
  if (request.url !== '/mcp') return send(404)
  if (request.method !== 'POST') return send(405)
  let message: AgentMessage
  try {
    const value: unknown = JSON.parse(await read(request))
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Not a message')
    message = value as AgentMessage
  } catch {
    return send(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: "This isn't a JSON-RPC message." } })
  }
  const result = await ask(window, message)
  if (result) send(200, result)
  else send(202)
}

function listen(getWindow: () => BrowserWindow, port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const next = createServer((request, response) => {
      answer(request, response, getWindow()).catch((error: unknown) => {
        log('agents', String(error))
        if (!response.headersSent) response.writeHead(500)
        response.end()
      })
    })
    next.once('error', reject)
    // Only this computer can reach it.
    next.listen(port, '127.0.0.1', () => resolve(next))
  })
}

async function start(getWindow: () => BrowserWindow): Promise<void> {
  if (server) return
  problem = null
  try {
    server = await listen(getWindow, usualPort).catch(() => listen(getWindow, 0))
    await store({ port: (server.address() as AddressInfo).port })
  } catch (error) {
    server = null
    problem = `AI agents can't connect. ${String(error)}`
  }
}

async function stop(): Promise<void> {
  const old = server
  server = null
  old?.close()
  old?.closeAllConnections()
  await store({ port: null })
}

async function listFiles(): Promise<FileInfo[]> {
  const { folder } = await load()
  const names = await readdir(folder).catch(() => [])
  const files = await Promise.all(names.filter((name) => extname(name).toLowerCase() === '.drva').map((name) => describe(allowFile(join(folder, name))).catch(() => null)))
  return files.filter((file) => file !== null).sort((a, b) => b.modified - a.modified)
}

async function save(type: AgentFileType, name: string, data: Uint8Array | string): Promise<string> {
  const { isOn, folder } = await load()
  if (!isOn || !fileTypes.includes(type)) throw new Error("This can't be saved.")
  await mkdir(folder, { recursive: true })
  const path = resolve(await freePath(folder, String(name), type))
  await writeSafely(path, type === 'pdf' ? await printToPdf(String(data)) : data)
  if (type === 'drva') allowFile(path)
  return path
}

export function registerAgentHandlers(getWindow: () => BrowserWindow): void {
  ipcMain.handle(channels.getAgents, stateNow)
  ipcMain.handle(channels.changeAgents, async (_event, changes: Partial<AgentSettings>) => {
    const { isOn, canChange, allowsSensitive } = { ...(await load()), ...changes }
    await store({ isOn: isOn === true, canChange: canChange === true, allowsSensitive: allowsSensitive === true })
    if (isOn) await start(getWindow)
    else await stop()
    return stateNow()
  })
  ipcMain.handle(channels.chooseAgentFolder, async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), { defaultPath: (await load()).folder, properties: ['openDirectory', 'createDirectory'] })
    if (!canceled && filePaths[0]) await store({ folder: filePaths[0] })
    return stateNow()
  })
  ipcMain.handle(channels.listAgentFiles, listFiles)
  ipcMain.handle(channels.saveAgentFile, (_event, type: AgentFileType, name: string, data: Uint8Array | string) => save(type, name, data))
  ipcMain.on(channels.agentAnswer, (_event, key: string, result: AgentAnswer | null) => waiting.get(key)?.(result))
  // Whoever turned it on wants it the next time too.
  void load().then(({ isOn }) => (isOn ? start(getWindow) : undefined))
}
