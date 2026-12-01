import { defineConfig } from '@playwright/test'

// Electron tests only: each test launches the built app itself, so there are no browser projects.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  workers: 1,
  reporter: process.env['CI'] ? 'github' : 'list',
})
