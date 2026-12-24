import type { ExportType, FileInfo } from './api'

/** What the user lets AI agents on this computer do. */
export interface AgentSettings {
  readonly isOn: boolean
  /** Otherwise they only look, and save copies. */
  readonly canChange: boolean
  /** Whether they may also use drawings above UNCLASSIFIED. */
  readonly allowsSensitive: boolean
  /** The only place where they save files. */
  readonly folder: string
}

export interface AgentState extends AgentSettings {
  /** Null while it's off. */
  readonly address: string | null
  /** What to paste into the settings of an AI app, which then starts the connection by itself. */
  readonly setup: string
  /** The same for an app that connects to an address. It has the secret in it. */
  readonly addressSetup: string | null
  readonly problem: string | null
}

export type AgentFileType = Exclude<ExportType, 'tex' | 'drvapack' | 'zip'> | 'drva'

/** One message of the Model Context Protocol, which is JSON-RPC. */
export interface AgentMessage {
  readonly jsonrpc: '2.0'
  readonly id?: string | number | null
  readonly method?: string
  readonly params?: unknown
}
export interface AgentAnswer {
  readonly jsonrpc: '2.0'
  readonly id: string | number | null
  readonly result?: unknown
  readonly error?: { readonly code: number; readonly message: string }
}

/** Null on the website, because a browser can't take connections. */
export interface AgentsApi {
  getState(): Promise<AgentState>
  change(settings: Partial<Omit<AgentSettings, 'folder'>>): Promise<AgentState>
  /** Asks for the folder. */
  chooseFolder(): Promise<AgentState>
  /** The drawings in the folder. */
  listFiles(): Promise<FileInfo[]>
  /** Puts a file in the folder, under a name that isn't taken. For a PDF, the data is a web page. Returns where it is. */
  save(type: AgentFileType, name: string, data: Uint8Array | string): Promise<string>
  /** Null needs no answer. */
  onMessage(answer: (message: AgentMessage) => Promise<AgentAnswer | null>): void
}
