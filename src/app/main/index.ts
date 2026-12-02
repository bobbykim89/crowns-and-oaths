import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, Menu } from 'electron'
import { WINDOW_CHANNELS } from '../window-api'
import { isAllowedNavigation } from './navigation'
import { handleWindowCommand } from './window-commands'
import { mainWindowOptions } from './window-options'

function createWindow(): void {
  const win = new BrowserWindow(
    mainWindowOptions(join(import.meta.dirname, '../preload/index.cjs')),
  )
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']

  win.once('ready-to-show', () => win.show())

  for (const channel of Object.values(WINDOW_CHANNELS)) {
    ipcMain.on(channel, (event) => {
      if (event.sender !== win.webContents) return // only our own page may send window commands
      handleWindowCommand(channel, win)
    })
  }
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url, devServerUrl)) event.preventDefault()
  })

  if (!app.isPackaged) {
    win.webContents.on('before-input-event', (_event, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools()
    })
  }

  if (devServerUrl) {
    void win.loadURL(devServerUrl)
  } else {
    void win.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
}

Menu.setApplicationMenu(null)

void app.whenReady().then(createWindow)

// It's a game, not a document app: quit when the window closes, on Mac too.
app.on('window-all-closed', () => app.quit())
