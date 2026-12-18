import { chmod, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { settingsStore } from './settings-store'

/** A fresh folder, and the store on its `settings.json`. */
async function fresh() {
  const dir = await mkdtemp(join(tmpdir(), 'crowns-settings-'))
  const file = join(dir, 'settings.json')
  return { dir, file, store: settingsStore(file) }
}

test('a missing or damaged file reads as null', async () => {
  const { file, store } = await fresh()
  expect(await store.read()).toBeNull()
  await writeFile(file, '{"keys": ')
  expect(await store.read()).toBeNull()
})

test('a change merges into the file, over a damaged one too', async () => {
  const { file, store } = await fresh()
  await store.change({ autosave: false })
  await store.change({ language: 'xx' })
  expect(await store.read()).toEqual({ autosave: false, language: 'xx' })
  expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ autosave: false, language: 'xx' })
  await writeFile(file, 'not json')
  await store.change({ fullscreen: true })
  expect(await store.read()).toEqual({ fullscreen: true })
})

test('two changes at once both land', async () => {
  const { store } = await fresh()
  await Promise.all([store.change({ autosave: false }), store.change({ language: 'xx' })])
  expect(await store.read()).toEqual({ autosave: false, language: 'xx' })
})

test('a change that fails to write leaves the old file whole', async () => {
  const { dir, store } = await fresh()
  await store.change({ autosave: false })
  await chmod(dir, 0o500)
  try {
    await expect(store.change({ language: 'xx' })).rejects.toThrow()
  } finally {
    await chmod(dir, 0o700)
  }
  expect(await store.read()).toEqual({ autosave: false })
  expect((await readdir(dir)).filter((f) => f.endsWith('.tmp'))).toEqual([])
  // The store still works after a failure.
  await store.change({ language: 'xx' })
  expect(await store.read()).toEqual({ autosave: false, language: 'xx' })
})

test('a patch that is not a plain object is refused', async () => {
  const { store } = await fresh()
  await expect(store.change([] as unknown as Record<string, unknown>)).rejects.toThrow()
  await expect(store.change(null as unknown as Record<string, unknown>)).rejects.toThrow()
  expect(await store.read()).toBeNull()
})
