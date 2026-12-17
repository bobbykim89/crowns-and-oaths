import { execSync } from 'node:child_process'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import packageJson from './package.json' with { type: 'json' }
import { buildId } from './scripts/build-stamp'

export default defineConfig(({ mode }) => ({
  main: {
    build: {
      rollupOptions: {
        input: { index: resolve(import.meta.dirname, 'src/app/main/index.ts') },
      },
    },
  },
  // Sandboxed preloads can't be ES modules, so this one is built as CommonJS.
  preload: {
    build: {
      rollupOptions: {
        input: { index: resolve(import.meta.dirname, 'src/app/preload/index.ts') },
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    root: resolve(import.meta.dirname, 'src/app/renderer'),
    plugins: [react()],
    // The game version and build ID that every save records (src/ui/build-info.ts).
    define: {
      __GAME_VERSION__: JSON.stringify(packageJson.version),
      __BUILD_ID__: JSON.stringify(
        buildId(mode, process.env, () => execSync('git rev-parse HEAD').toString()),
      ),
    },
    build: {
      rollupOptions: {
        input: { index: resolve(import.meta.dirname, 'src/app/renderer/index.html') },
      },
    },
  },
}))
