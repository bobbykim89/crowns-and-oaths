import { defineConfig } from 'vitest/config'
import packageJson from './package.json' with { type: 'json' }

export default defineConfig({
  // The renderer's build stamp (electron.vite.config.ts); unit tests are a test build.
  define: {
    __GAME_VERSION__: JSON.stringify(packageJson.version),
    __BUILD_ID__: JSON.stringify('test'),
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts', 'scripts/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    environment: 'node',
  },
})
