import { resolve } from 'node:path'
import { ESLint } from 'eslint'
import { expect, test } from 'vitest'

const eslint = new ESLint({ cwd: resolve(import.meta.dirname, '../..') })

/** Lints `code` as if it lived at `filePath` and returns the rule IDs it breaks. */
async function errorsFor(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return (result?.messages ?? []).map((m) => m.ruleId ?? `fatal: ${m.message}`)
}

const simFile = 'src/sim/fixture.ts'
const forbiddenImports = [
  "import { x } from '../render/map'",
  "import { x } from '../ui/App'",
  "import { x } from '../input/camera'",
  "import { x } from '../app/main/index'",
  "import { x } from '../../src/ui/App'",
  "import { x } from '../render'",
  "import { app } from 'electron'",
  "import * as PIXI from 'pixi.js'",
  "import React from 'react'",
  "import { createRoot } from 'react-dom/client'",
  "import { x } from '@pixi/sound'",
  "const x = await import('../input/camera')",
  "const x = await import('electron')",
  "type x = import('electron').BrowserWindow",
]

// Static imports break no-restricted-imports; import() expressions and types break no-restricted-syntax.
const boundaryRules = ['no-restricted-imports', 'no-restricted-syntax']

test.each(forbiddenImports)('src/sim rejects: %s', async (line) => {
  const errors = await errorsFor(`${line}\nexport const y = x`, simFile)
  expect(errors.filter((rule) => boundaryRules.includes(rule))).not.toEqual([])
})

test.each(['window', 'document', 'navigator', 'localStorage'])(
  'src/sim rejects the DOM global %s',
  async (g) => {
    expect(await errorsFor(`export const y = ${g}`, simFile)).toContain('no-restricted-globals')
  },
)

test('src/sim may import its own modules and src/data', async () => {
  expect(
    await errorsFor(
      "import { a } from './other'\nimport { b } from '../data/schema'\nexport const y = [a, b]",
      simFile,
    ),
  ).toEqual([])
})

test('the rule only applies inside src/sim', async () => {
  expect(
    await errorsFor("import { x } from '../render/map'\nexport const y = x", 'src/ui/fixture.ts'),
  ).toEqual([])
})

test('src/sim rejects Math.random', async () => {
  expect(await errorsFor('export const r = Math.random()', simFile)).toContain(
    'no-restricted-properties',
  )
})
