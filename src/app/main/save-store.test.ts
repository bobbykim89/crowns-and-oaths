import { chmod, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import type { SaveHeader } from '../../data/saves/save-file'
import { saveFileFor, saveStore } from './save-store'

const header = (over: Partial<SaveHeader> = {}): SaveHeader => ({
  format: 1,
  game: '0.1.0',
  pack: '0.1.0',
  build: 'test',
  name: 'Seirone, 1 January 149',
  kind: 'manual',
  country: 'seirone',
  day: 54_020,
  difficulty: 'journeyman',
  savedAt: 1_000,
  ...over,
})

/** A fresh folder holding an empty `saves/`, and the store on it. */
async function fresh() {
  const root = await mkdtemp(join(tmpdir(), 'crowns-saves-'))
  const dir = join(root, 'saves')
  return { root, dir, store: saveStore(dir) }
}

test('a save written is listed by its header and read back whole', async () => {
  const { store } = await fresh()
  const file = await store.write(header(), '{"day":1}')
  expect(await store.list()).toEqual([{ file, header: header() }])
  expect(await store.read(file)).toEqual({ header: header(), state: '{"day":1}' })
})

test("names can't escape saves/", async () => {
  const { root, dir, store } = await fresh()
  await store.write(header(), '{}')
  await writeFile(join(root, 'planted.crowns'), 'keep me')
  for (const file of [
    '../planted.crowns',
    'a/b.crowns',
    '..\\x.crowns',
    'notes.txt',
    'save-XYZ.crowns',
  ]) {
    expect(await store.read(file)).toBeNull()
    await store.remove(file)
  }
  expect(await readFile(join(root, 'planted.crowns'), 'utf8')).toBe('keep me')
  // A name is never a path: a save named like one is one file, inside the folder.
  const before = (await readdir(dir)).length
  await store.write(header({ name: '../../evil' }), '{}')
  expect((await readdir(dir)).length).toBe(before + 1)
  expect(await readdir(root)).toEqual(expect.arrayContaining(['saves', 'planted.crowns']))
  expect((await readdir(root)).length).toBe(2)
})

test('the same name is the same file; names differing in case are two', () => {
  const leon = saveFileFor({ kind: 'manual', name: 'Leon' }, [])
  expect(saveFileFor({ kind: 'manual', name: 'Leon' }, [])).toBe(leon)
  expect(saveFileFor({ kind: 'manual', name: 'leon' }, [])).not.toBe(leon)
  expect(leon).toMatch(/^save-[0-9a-f]{16}\.crowns$/)
  expect(saveFileFor({ kind: 'quick', name: 'Leon' }, [])).toBe('quick.crowns')
})

test('the write is atomic: a failed write leaves the old save whole', async () => {
  const { dir, store } = await fresh()
  const file = await store.write(header(), '{"first":true}')
  expect((await readdir(dir)).filter((f) => f.endsWith('.tmp'))).toEqual([])
  await chmod(dir, 0o500)
  try {
    await expect(store.write(header({ savedAt: 2_000 }), '{"second":true}')).rejects.toThrow()
  } finally {
    await chmod(dir, 0o700)
  }
  expect(await store.read(file)).toEqual({ header: header(), state: '{"first":true}' })
})

test('the autosave rotation keeps 3, overwriting the oldest', async () => {
  const { store } = await fresh()
  for (const savedAt of [1, 2, 3, 4, 5]) {
    await store.write(header({ kind: 'auto', savedAt }), '{}')
  }
  const autos = (await store.list()).filter((e) => e.file.startsWith('autosave-'))
  expect(autos.map((e) => (e.header as SaveHeader).savedAt).sort()).toEqual([3, 4, 5])
  expect(autos.map((e) => e.file).sort()).toEqual([
    'autosave-1.crowns',
    'autosave-2.crowns',
    'autosave-3.crowns',
  ])
})

test('junk in the folder: a .tmp and a stray file are ignored, a zero-byte save is damaged', async () => {
  const { dir, store } = await fresh()
  const good = await store.write(header(), '{}')
  await writeFile(join(dir, 'quick.crowns.tmp'), 'half a save')
  await writeFile(join(dir, 'notes.txt'), 'not a save')
  await writeFile(join(dir, 'autosave-1.crowns'), '')
  const list = await store.list()
  expect(list).toHaveLength(2)
  expect(list).toEqual(
    expect.arrayContaining([
      { file: good, header: header() },
      { file: 'autosave-1.crowns', header: null },
    ]),
  )
  expect(await store.read('autosave-1.crowns')).toBeNull()
})

test('the header is read without unzipping the whole state', async () => {
  const { store } = await fresh()
  const big = JSON.stringify({ filler: 'x'.repeat(5_000_000) })
  await store.write(header(), big)
  expect((await store.list())[0]!.header).toEqual(header())
})

test('a missing folder lists nothing, and deleting removes the save', async () => {
  const root = await mkdtemp(join(tmpdir(), 'crowns-saves-'))
  const store = saveStore(join(root, 'not-yet'))
  expect(await store.list()).toEqual([])
  const file = await store.write(header(), '{}')
  await store.remove(file)
  expect(await store.list()).toEqual([])
})

test('two writes at once both land, the later one last', async () => {
  const { store } = await fresh()
  const quick = header({ kind: 'quick', name: 'quick' })
  const files = await Promise.all([store.write(quick, '"first"'), store.write(quick, '"second"')])
  expect(files).toEqual(['quick.crowns', 'quick.crowns'])
  expect((await store.read('quick.crowns'))?.state).toBe('"second"')
})
