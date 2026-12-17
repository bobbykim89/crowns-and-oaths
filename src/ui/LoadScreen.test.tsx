// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { memorySaves } from '../../tests/support/memory-saves'
import { encodeState, newSaveHeader, type SaveHeader } from '../data/saves/save-file'
import { newGame, type GameState } from '../sim'
import { currentStamp } from './build-info'
import { ContentProvider } from './content-context'
import { LoadScreen } from './LoadScreen'

afterEach(cleanup)

const content = await loadBaseContent()
const stamp = currentStamp(content)
const seirone = newGame(content.rules, 1, 'seirone')
const leon = { ...newGame(content.rules, 1, 'leon'), day: seirone.day + 40 }

/** A save folder holding `games`, each as a named save. */
async function folder(
  games: readonly { game: GameState; name: string; savedAt: number; over?: Partial<SaveHeader> }[],
) {
  const saves = memorySaves()
  for (const { game, name, savedAt, over } of games) {
    await saves.write(
      { ...newSaveHeader(game, stamp, 'manual', name, savedAt), ...over },
      encodeState(game),
    )
  }
  return saves
}

function show(
  saves: ReturnType<typeof memorySaves>,
  options: { askFirst?: boolean; escapeKey?: boolean } = {},
) {
  const onLoad = vi.fn<(game: GameState) => void>()
  const onBack = vi.fn()
  render(
    <ContentProvider content={content}>
      <LoadScreen
        saves={saves}
        stamp={stamp}
        onLoad={onLoad}
        onBack={onBack}
        askFirst={options.askFirst ?? false}
        escapeKey={options.escapeKey ?? false}
      />
    </ContentProvider>,
  )
  return { onLoad, onBack }
}

const rows = () => screen.findAllByTestId('save-row')

test('lists saves newest first, loads one, and deletes one after asking', async () => {
  const saves = await folder([
    { game: seirone, name: 'Old', savedAt: 1_000 },
    { game: leon, name: 'New', savedAt: 2_000 },
  ])
  const { onLoad } = show(saves)
  const [first, second] = await rows()
  expect(first!.textContent).toContain('New')
  expect(first!.textContent).toContain('Leon')
  expect(first!.textContent).toContain('10 February 149')
  expect(second!.textContent).toContain('Old')
  fireEvent.click(within(first!).getByRole('button', { name: 'Load' }))
  await vi.waitFor(() => expect(onLoad).toHaveBeenCalled())
  expect(onLoad.mock.calls[0]![0].player).toBe('leon')
  expect(onLoad.mock.calls[0]![0].day).toBe(leon.day)

  fireEvent.click(within(second!).getByRole('button', { name: 'Delete' }))
  expect(saves.files.size).toBe(2)
  fireEvent.click(
    within(screen.getByRole('dialog', { name: /^Delete / })).getByRole('button', {
      name: 'Delete',
    }),
  )
  await vi.waitFor(() => expect(saves.files.size).toBe(1))
  await vi.waitFor(() => expect(screen.getAllByTestId('save-row')).toHaveLength(1))
})

test('a refused save is greyed with its reason and can still be deleted', async () => {
  const saves = await folder([
    { game: seirone, name: 'Older build', savedAt: 1_000, over: { game: '0.0.9' } },
  ])
  const { onLoad } = show(saves)
  const [row] = await rows()
  expect(row!.textContent).toContain(`Made with version 0.0.9; this is ${stamp.game}`)
  expect(within(row!).queryByRole('button', { name: 'Load' })).toBeNull()
  expect(row!.className).toContain('refused')
  fireEvent.click(within(row!).getByRole('button', { name: 'Delete' }))
  fireEvent.click(
    within(screen.getByRole('dialog', { name: /^Delete / })).getByRole('button', {
      name: 'Delete',
    }),
  )
  await vi.waitFor(() => expect(saves.files.size).toBe(0))
  expect(await screen.findByText('No saves yet')).toBeTruthy()
  expect(onLoad).not.toHaveBeenCalled()
})

test('in a game, loading asks first', async () => {
  const saves = await folder([{ game: leon, name: 'Mine', savedAt: 1_000 }])
  const { onLoad } = show(saves, { askFirst: true })
  const [row] = await rows()
  fireEvent.click(within(row!).getByRole('button', { name: 'Load' }))
  const ask = screen.getByRole('dialog', {
    name: 'Load Mine? Progress since your last save is lost.',
  })
  expect(onLoad).not.toHaveBeenCalled()
  fireEvent.click(within(ask).getByRole('button', { name: 'Load' }))
  await vi.waitFor(() => expect(onLoad).toHaveBeenCalled())
})

test('Esc backs out when it has its own key', async () => {
  const saves = await folder([])
  const own = show(saves, { escapeKey: true })
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(own.onBack).toHaveBeenCalledTimes(1)
  cleanup()
  const none = show(saves)
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(none.onBack).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(none.onBack).toHaveBeenCalledTimes(1)
})

test('Esc while the Delete question is open cancels the question', async () => {
  const saves = await folder([{ game: seirone, name: 'Mine', savedAt: 1_000 }])
  const { onBack } = show(saves, { escapeKey: true })
  await rows()
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
  expect(screen.getByText("Delete Mine? It can't be undone.")).toBeTruthy()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByText("Delete Mine? It can't be undone.")).toBeNull()
  expect(onBack).not.toHaveBeenCalled()
  expect(await rows()).toHaveLength(1)
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(onBack).toHaveBeenCalledTimes(1)
})

test('a save that turns out damaged when read is marked so, not thrown', async () => {
  const saves = await folder([{ game: seirone, name: 'Gone', savedAt: 1_000 }])
  saves.read = () => Promise.resolve(null)
  const { onLoad } = show(saves)
  const [row] = await rows()
  fireEvent.click(within(row!).getByRole('button', { name: 'Load' }))
  expect(await screen.findByText('This file is damaged')).toBeTruthy()
  expect(onLoad).not.toHaveBeenCalled()
})

test('a read still pending when the screen closes loads nothing', async () => {
  const saves = await folder([{ game: leon, name: 'Mine', savedAt: 1_000 }])
  let release!: () => void
  const read = saves.read
  saves.read = (file) => new Promise((r) => (release = () => void read(file).then(r)))
  const onLoad = vi.fn<(game: GameState) => void>()
  const { unmount } = render(
    <ContentProvider content={content}>
      <LoadScreen
        saves={saves}
        stamp={stamp}
        onLoad={onLoad}
        onBack={() => {}}
        askFirst={false}
        escapeKey={false}
      />
    </ContentProvider>,
  )
  const [row] = await rows()
  fireEvent.click(within(row!).getByRole('button', { name: 'Load' }))
  unmount()
  release()
  await new Promise((r) => setTimeout(r, 0))
  expect(onLoad).not.toHaveBeenCalled()
})
