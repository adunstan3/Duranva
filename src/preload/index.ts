import { contextBridge, ipcRenderer } from 'electron'
import type { AgentMessage } from '../shared/agents'
import { channels, type DuranvaApi, type UpdateState } from '../shared/api'
import { serverMethods, type ServerApi } from '../shared/sharing'

const server = Object.fromEntries(serverMethods.map((method) => [method, (...args: unknown[]) => ipcRenderer.invoke(channels.server, method, ...args)])) as unknown as ServerApi

const api: DuranvaApi = {
  isWebsite: false,
  server,
  demo: {
    getState: () => ipcRenderer.invoke(channels.getDemo),
    start: (isShared) => ipcRenderer.invoke(channels.startDemo, isShared),
    join: (address) => ipcRenderer.invoke(channels.joinDemo, address),
    stop: () => ipcRenderer.invoke(channels.stopDemo),
    openWebsite: () => ipcRenderer.invoke(channels.openDemoWebsite)
  },
  agents: {
    getState: () => ipcRenderer.invoke(channels.getAgents),
    change: (settings) => ipcRenderer.invoke(channels.changeAgents, settings),
    chooseFolder: () => ipcRenderer.invoke(channels.chooseAgentFolder),
    listFiles: () => ipcRenderer.invoke(channels.listAgentFiles),
    save: (type, name, data) => ipcRenderer.invoke(channels.saveAgentFile, type, name, data),
    onMessage: (answer) =>
      void ipcRenderer.on(channels.agentMessage, (_event, key: string, message: AgentMessage) => {
        void answer(message).then((result) => ipcRenderer.send(channels.agentAnswer, key, result))
      })
  },
  onLive: (listener) => void ipcRenderer.on(channels.live, (_event, key: string, message: object) => listener(key, message)),
  getVersion: () => ipcRenderer.invoke(channels.getVersion),
  isOnline: () => ipcRenderer.invoke(channels.isOnline),
  paste: () => ipcRenderer.invoke(channels.paste),
  listFiles: () => ipcRenderer.invoke(channels.listFiles),
  openFile: (path) => ipcRenderer.invoke(channels.openFile, path),
  saveFile: (request) => ipcRenderer.invoke(channels.saveFile, request),
  renameFile: (path, name) => ipcRenderer.invoke(channels.renameFile, path, name),
  duplicateFile: (path) => ipcRenderer.invoke(channels.duplicateFile, path),
  forgetRecent: (path) => ipcRenderer.invoke(channels.forgetRecent, path),
  readDraft: (id) => ipcRenderer.invoke(channels.readDraft, id),
  writeDraft: (id, data) => ipcRenderer.invoke(channels.writeDraft, id, data),
  removeDraft: (id, recycle) => ipcRenderer.invoke(channels.removeDraft, id, recycle),
  exportFiles: (type, files, mark) => ipcRenderer.invoke(channels.exportFiles, type, files, mark),
  exportPdf: (name, html, mark) => ipcRenderer.invoke(channels.exportPdf, name, html, mark),
  print: (html, landscape) => ipcRenderer.invoke(channels.print, html, landscape),
  findSubject: (pixels) => ipcRenderer.invoke(channels.findSubject, pixels),
  getDiagnostics: () => ipcRenderer.invoke(channels.getDiagnostics),
  restartWindow: () => ipcRenderer.invoke(channels.restartWindow),
  setFullScreen: (on, edgeColour) => ipcRenderer.invoke(channels.setFullScreen, on, edgeColour),
  setTitleBarColours: (background, symbols) => ipcRenderer.invoke(channels.setTitleBarColours, background, symbols),
  captureWindow: () => ipcRenderer.invoke(channels.captureWindow),
  listLibrary: () => ipcRenderer.invoke(channels.listLibrary),
  saveLibraryItem: (item) => ipcRenderer.invoke(channels.saveLibraryItem, item),
  removeLibraryItem: (id) => ipcRenderer.invoke(channels.removeLibraryItem, id),
  startRecording: (type) => ipcRenderer.invoke(channels.startRecording, type),
  writeRecording: (name, data) => ipcRenderer.invoke(channels.writeRecording, name, data),
  listRecordings: () => ipcRenderer.invoke(channels.listRecordings),
  saveRecording: (name) => ipcRenderer.invoke(channels.saveRecording, name),
  removeRecording: (name) => ipcRenderer.invoke(channels.removeRecording, name),
  getUpdateState: () => ipcRenderer.invoke(channels.getUpdateState),
  onUpdateChanged: (listener) => {
    const forward = (_event: unknown, state: UpdateState) => listener(state)
    ipcRenderer.on(channels.updateChanged, forward)
    return () => void ipcRenderer.removeListener(channels.updateChanged, forward)
  },
  checkForUpdates: (quietly) => ipcRenderer.invoke(channels.checkForUpdates, quietly),
  installUpdate: () => ipcRenderer.invoke(channels.installUpdate),
  installUpdateFile: () => ipcRenderer.invoke(channels.installUpdateFile),
  getPreviousVersion: () => ipcRenderer.invoke(channels.getPreviousVersion),
  installPreviousVersion: () => ipcRenderer.invoke(channels.installPreviousVersion),
  takeRequestedFile: () => ipcRenderer.invoke(channels.takeRequestedFile),
  onFileRequested: (listener) => void ipcRenderer.on(channels.fileRequested, () => listener()),
  onClosing: (save) =>
    void ipcRenderer.on(channels.closing, () => {
      void save().then(
        () => ipcRenderer.send(channels.readyToClose, null),
        (error: unknown) => ipcRenderer.send(channels.readyToClose, String(error))
      )
    })
}

contextBridge.exposeInMainWorld('duranva', api)
