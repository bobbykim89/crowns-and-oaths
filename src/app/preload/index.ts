// Runs in the sandboxed preload: it may only use contextBridge and ipcRenderer.
import { contextBridge, ipcRenderer } from 'electron'
import { CONTENT_CHANNELS, type GameContentApi } from '../content-api'
import { SAVE_CHANNELS, type GameSavesApi } from '../save-api'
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

const saves: GameSavesApi = {
  list: () => ipcRenderer.invoke(SAVE_CHANNELS.list),
  write: (header, state) => ipcRenderer.invoke(SAVE_CHANNELS.write, header, state),
  read: (file) => ipcRenderer.invoke(SAVE_CHANNELS.read, file),
  remove: (file) => ipcRenderer.invoke(SAVE_CHANNELS.remove, file),
}

contextBridge.exposeInMainWorld('gameSaves', saves)
