// Runs in the sandboxed preload: it may only use contextBridge and ipcRenderer.
import { contextBridge, ipcRenderer } from 'electron'
import { CONTENT_CHANNELS, type GameContentApi } from '../content-api'
import { SAVE_CHANNELS, type GameSavesApi } from '../save-api'
import { SETTINGS_CHANNELS, type GameSettingsApi } from '../settings-api'
import { FULLSCREEN_CHANGED, WINDOW_CHANNELS, type GameWindowApi } from '../window-api'

const api: GameWindowApi = {
  toggleFullscreen: () => ipcRenderer.send(WINDOW_CHANNELS.toggleFullscreen),
  setFullscreen: (on) => ipcRenderer.send(WINDOW_CHANNELS.setFullscreen, on),
  onFullscreenChange(listener) {
    const forward = (_event: Electron.IpcRendererEvent, on: unknown) => {
      if (typeof on === 'boolean') listener(on)
    }
    ipcRenderer.on(FULLSCREEN_CHANGED, forward)
    return () => ipcRenderer.removeListener(FULLSCREEN_CHANGED, forward)
  },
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

const settings: GameSettingsApi = {
  read: () => ipcRenderer.invoke(SETTINGS_CHANNELS.read),
  change: (patch) => ipcRenderer.invoke(SETTINGS_CHANNELS.change, patch),
}

contextBridge.exposeInMainWorld('gameSettings', settings)
