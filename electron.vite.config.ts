import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        input: { index: resolve(import.meta.dirname, 'src/app/main/index.ts') },
      },
    },
  },
  renderer: {
    root: resolve(import.meta.dirname, 'src/app/renderer'),
    plugins: [react()],
    build: {
      rollupOptions: {
        input: { index: resolve(import.meta.dirname, 'src/app/renderer/index.html') },
      },
    },
  },
})
