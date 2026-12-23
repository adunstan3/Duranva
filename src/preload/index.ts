import { contextBridge, ipcRenderer } from 'electron'
import { channels, type DuranvaApi } from '../shared/api'

const api: DuranvaApi = {
  getVersion: () => ipcRenderer.invoke(channels.getVersion)
}

contextBridge.exposeInMainWorld('duranva', api)
