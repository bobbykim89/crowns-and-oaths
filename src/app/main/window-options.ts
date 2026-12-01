import type { BrowserWindowConstructorOptions } from 'electron'

/** Options for the single game window. Kept free of Electron runtime calls so it can be unit tested. */
export function mainWindowOptions(): BrowserWindowConstructorOptions {
  return {
    width: 1600,
    height: 900,
    minWidth: 1280,
    minHeight: 720,
    resizable: true,
    title: 'Crowns and Oaths',
    show: false,
    backgroundColor: '#1b1d22',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  }
}
