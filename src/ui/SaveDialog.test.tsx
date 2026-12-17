// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { memorySaves } from '../../tests/support/memory-saves'
import { encodeState, newSaveHeader, type SaveKind } from '../data/saves/save-file'
import { newGame } from '../sim'
import { currentStamp } from './build-info'
import { ContentProvider } from './content-context'
import { SaveDialog } from './SaveDialog'

afterEach(cleanup)

const content = await loadBaseContent()
const stamp = currentStamp(content)
const seirone = newGame(content.rules, 1, 'seirone')

async function folder(saves: readonly { name: string; savedAt: number; kind?: SaveKind }[]) {
  const store = memorySaves()
  for (const { name, savedAt, kind } of saves) {
    await store.write(
      newSaveHeader(seirone, stamp, kind ?? 'manual', name, savedAt),
      encodeState(seirone),
    )
  }
  return store
}

function show(store: ReturnType<typeof memorySaves>, onSave = vi.fn(() => Promise.resolve(true))) {
  const onBack = vi.fn()
  render(
    <ContentProvider content={content}>
      <SaveDialog
        saves={store}
        defaultName="Seirone, 1 January 149"
        onSave={onSave}
        onBack={onBack}
      />
    </ContentProvider>,
  )
  return { onSave, onBack }
}

const nameBox = () => screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement
const saveButton = () =>
  within(screen.getByRole('dialog', { name: 'Save' })).getByRole('button', { name: 'Save' })
/** Waits until the list has arrived and Save can be pressed. */
const listed = () => vi.waitFor(() => expect(saveButton().getAttribute('aria-disabled')).toBeNull())

test('it lists the saves already made, newest first', async () => {
  const store = await folder([
    { name: 'Old', savedAt: 1_000 },
    { name: 'New', savedAt: 3_000 },
    { name: 'quick', savedAt: 2_000, kind: 'quick' },
  ])
  show(store)
  const rows = await screen.findAllByTestId('save-row')
  expect(rows.map((r) => r.querySelector('strong')?.textContent)).toEqual(['New', 'quick', 'Old'])
})

test('the name starts as the country and date, and Save writes it', async () => {
  const { onSave } = show(await folder([]))
  expect(nameBox().value).toBe('Seirone, 1 January 149')
  await listed()
  fireEvent.click(saveButton())
  await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith('Seirone, 1 January 149'))
})

test('an existing name asks before saving over it; a name differing in case does not', async () => {
  const store = await folder([{ name: 'Mine', savedAt: 1_000 }])
  const { onSave } = show(store)
  await screen.findAllByTestId('save-row')
  fireEvent.change(nameBox(), { target: { value: 'mine' } })
  fireEvent.click(saveButton())
  await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith('mine'))

  fireEvent.change(nameBox(), { target: { value: 'Mine' } })
  fireEvent.click(saveButton())
  const ask = screen.getByRole('dialog', {
    name: 'A save named Mine already exists. Save over it?',
  })
  expect(onSave).toHaveBeenCalledTimes(1)
  fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }))
  expect(onSave).toHaveBeenCalledTimes(1)
  fireEvent.click(saveButton())
  fireEvent.click(
    within(screen.getByRole('dialog', { name: /already exists/ })).getByRole('button', {
      name: 'Save over it',
    }),
  )
  await vi.waitFor(() => expect(onSave).toHaveBeenLastCalledWith('Mine'))
})

test('an empty name greys Save; names are trimmed and cut at 60', async () => {
  const { onSave } = show(await folder([]))
  await listed()
  fireEvent.change(nameBox(), { target: { value: '   ' } })
  expect(saveButton().getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(saveButton())
  expect(onSave).not.toHaveBeenCalled()
  expect(nameBox().maxLength).toBe(60)
  fireEvent.change(nameBox(), { target: { value: `  ${'a'.repeat(70)}  ` } })
  fireEvent.click(saveButton())
  await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith('a'.repeat(60)))
})

test('a failed save says so and stays open; Back goes back', async () => {
  const { onBack } = show(
    await folder([]),
    vi.fn(() => Promise.resolve(false)),
  )
  await listed()
  fireEvent.click(saveButton())
  expect(await screen.findByText("The game couldn't be saved")).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(onBack).toHaveBeenCalledTimes(1)
})

test('Save waits for the list, so a name already used always asks', async () => {
  const store = await folder([{ name: 'Seirone, 1 January 149', savedAt: 1_000 }])
  let release!: () => void
  const listed = store.list()
  const slow = {
    ...store,
    list: () => new Promise<Awaited<typeof listed>>((r) => (release = () => void listed.then(r))),
  }
  const { onSave } = show(slow as typeof store)
  expect(saveButton().getAttribute('aria-disabled')).toBe('true')
  fireEvent.keyDown(nameBox(), { key: 'Enter' })
  fireEvent.click(saveButton())
  expect(onSave).not.toHaveBeenCalled()
  release()
  await vi.waitFor(() => expect(saveButton().getAttribute('aria-disabled')).toBeNull())
  fireEvent.click(saveButton())
  expect(screen.getByRole('dialog', { name: /already exists/ })).toBeTruthy()
  expect(onSave).not.toHaveBeenCalled()
})
