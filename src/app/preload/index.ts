// Runs in the sandboxed preload: it may only use contextBridge and ipcRenderer.
import { contextBridge, ipcRenderer } from 'electron'
import { CONTENT_CHANNELS, type GameContentApi } from '../content-api'
import { WINDOW_CHANNELS, type GameWindowApi } from '../window-api'

const api: GameWindowApi = {
  toggleFullscreen: () => ipcRenderer.send(WINDOW_CHANNELS.toggleFullscreen),
  quit: () => ipcRenderer.send(WINDOW_CHANNELS.quit),
}

contextBridge.exposeInMainWorld('gameWindow', api)

const content: GameContentApi = {
  loadBasePack: () => ipcRenderer.invoke(CONTENT_CHANNELS.loadBasePack),
}

contextBridge.exposeInMainWorld('gameContent', content)
