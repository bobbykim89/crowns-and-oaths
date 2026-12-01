import { join } from 'node:path'
import { app, BrowserWindow, Menu } from 'electron'
import { isAllowedNavigation } from './navigation'
import { mainWindowOptions } from './window-options'

function createWindow(): void {
  const win = new BrowserWindow(mainWindowOptions())
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']

  win.once('ready-to-show', () => win.show())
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
