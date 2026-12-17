import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, Menu } from 'electron'
import { CONTENT_CHANNELS } from '../content-api'
import { SAVE_CHANNELS } from '../save-api'
import { WINDOW_CHANNELS } from '../window-api'
import { isAllowedNavigation } from './navigation'
import { contentRoot, readPackFiles } from './pack-reader'
import { saveStore } from './save-store'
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
  ipcMain.handle(CONTENT_CHANNELS.loadBasePack, (event) => {
    if (event.sender !== win.webContents) throw new Error('Only the game window may load content')
    // e2e builds can point at a copy of the content, so a test can load a deliberately broken pack.
    const override = import.meta.env.MODE === 'e2e' ? process.env['CROWNS_CONTENT_DIR'] : undefined
    return readPackFiles(join(contentRoot(app, process.resourcesPath, override), 'base'))
  })
  // The saves folder in the user-data folder; only the game window may use it.
  const saves = saveStore(join(app.getPath('userData'), 'saves'))
  const own = (event: Electron.IpcMainInvokeEvent) => {
    if (event.sender !== win.webContents) throw new Error('Only the game window may use saves')
  }
  ipcMain.handle(SAVE_CHANNELS.list, (event) => (own(event), saves.list()))
  ipcMain.handle(SAVE_CHANNELS.write, (event, header: unknown, state: unknown) => {
    own(event)
    if (typeof state !== 'string') throw new Error('A save state must be text')
    return saves.write(header as Parameters<typeof saves.write>[0], state)
  })
  ipcMain.handle(
    SAVE_CHANNELS.read,
    (event, file: unknown) => (own(event), typeof file === 'string' ? saves.read(file) : null),
  )
  ipcMain.handle(
    SAVE_CHANNELS.remove,
    (event, file: unknown) => (
      own(event),
      typeof file === 'string' ? saves.remove(file) : undefined
    ),
  )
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

// e2e builds keep each test's saves in its own folder, never the player's.
const userData = import.meta.env.MODE === 'e2e' ? process.env['CROWNS_USER_DATA_DIR'] : undefined
if (userData) app.setPath('userData', userData)

void app.whenReady().then(createWindow)

// It's a game, not a document app: quit when the window closes, on Mac too.
app.on('window-all-closed', () => app.quit())
