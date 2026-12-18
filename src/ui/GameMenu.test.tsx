// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen, within } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import type { ActionId } from '../data/key-bindings'
import { GameMenu } from './GameMenu'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'

afterEach(cleanup)

const opens = { onOpenSave: () => {}, onOpenLoad: () => {}, onOpenSettings: () => {} }

const content = await loadBaseContent()
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>{children}</ContentProvider>
    ),
  })

test('the game menu: Resume sends Esc, Exit Game exits, Save and Load open their screens', () => {
  const seen: ActionId[] = []
  const opened: string[] = []
  let exited = 0
  render(
    <GameMenu
      onAction={(a) => seen.push(a)}
      onExit={() => exited++}
      onExitToTitle={() => {}}
      onOpenSave={() => opened.push('save')}
      onOpenLoad={() => opened.push('load')}
      onOpenSettings={() => opened.push('settings')}
    />,
  )
  expect(screen.getByRole('dialog', { name: 'Game menu' }).getAttribute('aria-modal')).toBe('true')
  fireEvent.click(screen.getByTitle('Resume (Esc)'))
  fireEvent.click(screen.getByTitle('Exit Game'))
  for (const name of ['Save', 'Load']) {
    const button = screen.getByRole('button', { name })
    expect(button.getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(button)
  }
  expect(screen.getByTitle('Load').getAttribute('aria-disabled')).toBeNull()
  const settings = screen.getByRole('button', { name: 'Settings' })
  expect(settings.getAttribute('aria-disabled')).toBeNull()
  expect(settings.title).toBe('Settings')
  fireEvent.click(settings)
  expect(seen).toEqual(['menu.escape'])
  expect(opened).toEqual(['save', 'load', 'settings'])
  expect(exited).toBe(1)
})

test("Save's tooltip names no key", () => {
  render(<GameMenu onAction={() => {}} onExit={() => {}} onExitToTitle={() => {}} {...opens} />)
  expect(screen.getByTitle('Save')).toBe(screen.getByRole('button', { name: 'Save' }))
})

test('the menu lists its buttons in order', () => {
  render(<GameMenu onAction={() => {}} onExit={() => {}} onExitToTitle={() => {}} {...opens} />)
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
    'Resume',
    'Save',
    'Load',
    'Settings',
    'Exit to title',
    'Exit Game',
  ])
})

test('Exit to title asks "Leave this game? Progress since your last save is lost.", then leaves', () => {
  let left = 0
  render(<GameMenu onAction={() => {}} onExit={() => {}} onExitToTitle={() => left++} {...opens} />)
  const ask = () => fireEvent.click(screen.getByRole('button', { name: 'Exit to title' }))
  ask()
  const question = screen.getByRole('dialog', {
    name: 'Leave this game? Progress since your last save is lost.',
  })
  expect(question.textContent).toContain('Leave this game? Progress since your last save is lost.')
  fireEvent.click(screen.getByRole('button', { name: 'Stay' }))
  expect(screen.queryByRole('dialog', { name: /Leave this game/ })).toBeNull()
  expect(left).toBe(0)
  ask()
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
  expect(left).toBe(1)
})

test('End campaign shows only once the player kept playing, and asks first', () => {
  render(<GameMenu onAction={() => {}} onExit={() => {}} onExitToTitle={() => {}} {...opens} />)
  expect(screen.queryByRole('button', { name: 'End campaign' })).toBeNull()
  cleanup()
  let ended = 0
  render(
    <GameMenu
      onAction={() => {}}
      onExit={() => {}}
      onExitToTitle={() => {}}
      onEndCampaign={() => ended++}
      {...opens}
    />,
  )
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
    'Resume',
    'Save',
    'Load',
    'Settings',
    'End campaign',
    'Exit to title',
    'Exit Game',
  ])
  fireEvent.click(screen.getByRole('button', { name: 'End campaign' }))
  const ask = 'End the campaign? The game ends here and its record follows.'
  expect(screen.getByRole('dialog', { name: ask })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Stay' }))
  expect(ended).toBe(0)
  fireEvent.click(screen.getByRole('button', { name: 'End campaign' }))
  fireEvent.click(
    within(screen.getByRole('dialog', { name: ask })).getByRole('button', { name: 'End campaign' }),
  )
  expect(ended).toBe(1)
})
