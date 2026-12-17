// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import type { ActionId } from '../data/key-bindings'
import { GameMenu } from './GameMenu'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'

afterEach(cleanup)

const content = await loadBaseContent()
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>{children}</ContentProvider>
    ),
  })

test('the game menu: Resume sends Esc, Exit Game exits, the rest are disabled for Phase 14', () => {
  const seen: ActionId[] = []
  let exited = 0
  render(
    <GameMenu onAction={(a) => seen.push(a)} onExit={() => exited++} onExitToTitle={() => {}} />,
  )
  expect(screen.getByRole('dialog', { name: 'Game menu' }).getAttribute('aria-modal')).toBe('true')
  fireEvent.click(screen.getByTitle('Resume (Esc)'))
  fireEvent.click(screen.getByTitle('Exit Game'))
  for (const title of [
    'Save (Ctrl+S) — Coming in Phase 14',
    'Load — Coming in Phase 14',
    'Settings — Coming in Phase 14',
  ]) {
    const button = screen.getByTitle(title)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(button)
  }
  expect(seen).toEqual(['menu.escape'])
  expect(exited).toBe(1)
})

test('the menu lists its buttons in order', () => {
  render(<GameMenu onAction={() => {}} onExit={() => {}} onExitToTitle={() => {}} />)
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
    'Resume',
    'Save',
    'Load',
    'Settings',
    'Exit to title',
    'Exit Game',
  ])
})

test('Exit to title asks, then leaves', () => {
  let left = 0
  render(<GameMenu onAction={() => {}} onExit={() => {}} onExitToTitle={() => left++} />)
  const ask = () => fireEvent.click(screen.getByRole('button', { name: 'Exit to title' }))
  ask()
  const question = screen.getByRole('dialog', {
    name: 'Leave this game? Its progress will be lost.',
  })
  expect(question.textContent).toContain('Leave this game? Its progress will be lost.')
  fireEvent.click(screen.getByRole('button', { name: 'Stay' }))
  expect(screen.queryByRole('dialog', { name: /Leave this game/ })).toBeNull()
  expect(left).toBe(0)
  ask()
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
  expect(left).toBe(1)
})
