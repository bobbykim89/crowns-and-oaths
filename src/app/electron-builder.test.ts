import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { parse } from 'yaml'

test("packaging copies content into the app's resources", () => {
  const config = parse(readFileSync('electron-builder.yml', 'utf8')) as {
    extraResources?: unknown[]
  }
  expect(config.extraResources).toContainEqual({ from: 'content', to: 'content' })
})
