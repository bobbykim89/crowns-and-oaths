import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, Menu } from 'electron'
import { CONTENT_CHANNELS } from '../content-api'
import { SAVE_CHANNELS } from '../save-api'
import { SETTINGS_CHANNELS } from '../settings-api'
import { FULLSCREEN_CHANGED, WINDOW_CHANNELS } from '../window-api'
import { isAllowedNavigation } from './navigation'
import { contentRoot, readPackFiles } from './pack-reader'
import { saveStore } from './save-store'
import { settingsStore } from './settings-store'
import { handleWindowCommand } from './window-commands'
import { mainWindowOptions } from './window-options'

async function createWindow(): Promise<void> {
  // The settings file is read before the window opens, so a fullscreen player starts fullscreen.
  const settings = settingsStore(join(app.getPath('userData'), 'settings.json'))
  const saved = await settings.read()
  const fullscreen = (saved as { fullscreen?: unknown } | null)?.fullscreen === true
  const win = new BrowserWindow(
    mainWindowOptions(join(import.meta.dirname, '../preload/index.cjs'), { fullscreen }),
  )
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']

  win.once('ready-to-show', () => win.show())

  for (const channel of Object.values(WINDOW_CHANNELS)) {
    ipcMain.on(channel, (event, arg: unknown) => {
      if (event.sender !== win.webContents) return // only our own page may send window commands
      handleWindowCommand(channel, win, arg)
    })
  }
  // The window is fullscreen's one source of truth: F11, Settings and the window manager all end here.
  const fullscreenChanged = (on: boolean) => {
    void settings.change({ fullscreen: on }).catch(() => {})
    win.webContents.send(FULLSCREEN_CHANGED, on)
  }
  win.on('enter-full-screen', () => fullscreenChanged(true))
  win.on('leave-full-screen', () => fullscreenChanged(false))
  // The settings file; only the game window may use it.
  const ownSettings = (event: Electron.IpcMainInvokeEvent) => {
    if (event.sender !== win.webContents) throw new Error('Only the game window may use settings')
  }
  ipcMain.handle(SETTINGS_CHANNELS.read, (event) => (ownSettings(event), settings.read()))
  ipcMain.handle(SETTINGS_CHANNELS.change, (event, patch: unknown) => {
    ownSettings(event)
    return settings.change(patch as Record<string, unknown>)
  })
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
