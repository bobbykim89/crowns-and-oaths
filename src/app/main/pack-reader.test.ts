import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, test } from 'vitest'
import { contentRoot, readPackFiles, toPackPath } from './pack-reader'

let dir: string
let pack: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'pack-reader-'))
  pack = join(dir, 'base')
  await mkdir(join(pack, 'common'), { recursive: true })
  await writeFile(join(pack, 'pack.json'), '{"id":"base"}')
  await writeFile(join(pack, 'common', 'calendar.json'), '{"months":[]}')
})

test('reads nested text files keyed by POSIX path', async () => {
  expect(await readPackFiles(pack)).toEqual({
    'common/calendar.json': '{"months":[]}',
    'pack.json': '{"id":"base"}',
  })
})

test('ignores other file types and dotfiles', async () => {
  await writeFile(join(pack, '.DS_Store'), 'x')
  await writeFile(join(pack, '.hidden.json'), '{}')
  await writeFile(join(pack, 'notes.txt'), 'x')
  await writeFile(join(pack, 'art.gif'), 'x')
  await writeFile(join(pack, 'common', 'names.yaml'), 'a: b')
  await mkdir(join(pack, 'wiki', 'en'), { recursive: true })
  await writeFile(join(pack, 'wiki', 'en', 'intro.md'), '# Hi')
  expect(Object.keys(await readPackFiles(pack)).sort()).toEqual([
    'common/calendar.json',
    'common/names.yaml',
    'pack.json',
    'wiki/en/intro.md',
  ])
})

test('reads .png files as bytes', async () => {
  await mkdir(join(pack, 'map'))
  await writeFile(join(pack, 'map', 'provinces.png'), new Uint8Array([137, 80, 78, 71]))
  const png = (await readPackFiles(pack))['map/provinces.png']
  expect(png).toBeInstanceOf(Uint8Array)
  expect([...(png as Uint8Array)]).toEqual([137, 80, 78, 71])
})

test('refuses a link out of the pack', async () => {
  await writeFile(join(dir, 'secret.json'), '{}')
  await symlink(join(dir, 'secret.json'), join(pack, 'outside.json'))
  await expect(readPackFiles(pack)).rejects.toThrow(
    'outside.json: links are not allowed in a content pack',
  )
})

test('refuses a linked folder', async () => {
  await mkdir(join(dir, 'elsewhere'))
  await symlink(join(dir, 'elsewhere'), join(pack, 'more'))
  await expect(readPackFiles(pack)).rejects.toThrow('more: links are not allowed in a content pack')
})

test('a missing pack folder is an error naming it', async () => {
  const missing = join(dir, 'nope')
  await expect(readPackFiles(missing)).rejects.toThrow(`${missing}: content pack folder not found`)
})

test('toPackPath turns Windows separators into slashes', () => {
  expect(toPackPath('common\\calendar.json', '\\')).toBe('common/calendar.json')
  expect(toPackPath('common/calendar.json', '/')).toBe('common/calendar.json')
})

const app = (isPackaged: boolean) => ({ isPackaged, getAppPath: () => '/repo' })

test('contentRoot: packaged apps read from their resources', () => {
  expect(contentRoot(app(true), '/opt/game/resources')).toBe(join('/opt/game/resources', 'content'))
})

test('contentRoot: dev and e2e builds read the repository content folder', () => {
  expect(contentRoot(app(false), '/ignored')).toBe(join('/repo', 'content'))
})

test('contentRoot: an override wins', () => {
  expect(contentRoot(app(true), '/opt/game/resources', '/tmp/broken')).toBe('/tmp/broken')
})
