import { resolve } from 'node:path'
import { ESLint } from 'eslint'
import { expect, test } from 'vitest'

const eslint = new ESLint({ cwd: resolve(import.meta.dirname, '../..') })

/** Lints `code` as if it lived at `filePath` and returns the rule IDs it breaks. */
async function errorsFor(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return (result?.messages ?? []).map((m) => m.ruleId ?? `fatal: ${m.message}`)
}

const inputFile = 'src/input/fixture.ts'
const forbidden = [
  "import { x } from '../render/map'",
  "import { x } from '../ui/App'",
  "import { x } from '../app/main/index'",
  "import { app as x } from 'electron'",
  "import * as x from 'pixi.js'",
  "import { x } from '@pixi/sound'",
  "import x from 'react'",
]

test.each(forbidden)('src/input rejects: %s', async (line) => {
  expect(await errorsFor(`${line}\nexport const y = x`, inputFile)).toContain(
    'no-restricted-imports',
  )
})

test('src/input may import src/data and its own modules', async () => {
  expect(
    await errorsFor(
      "import { a } from './camera'\nimport { b } from '../data/key-bindings'\nexport const y = [a, b]",
      inputFile,
    ),
  ).toEqual([])
})

test('src/input may use DOM globals (the DOM adapter lives here)', async () => {
  expect(await errorsFor('export const y = window', inputFile)).toEqual([])
})
