// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { TitleScreen } from './TitleScreen'

afterEach(cleanup)

const content = await loadBaseContent()

test('New game, Load, Settings and Quit press; Continue presses when offered', () => {
  const pressed: string[] = []
  const { rerender } = render(
    <ContentProvider content={content}>
      <TitleScreen
        onNewGame={() => pressed.push('new')}
        onLoad={() => pressed.push('load')}
        onSettings={() => pressed.push('settings')}
        onQuit={() => pressed.push('quit')}
      />
    </ContentProvider>,
  )
  for (const name of ['Continue', 'Load', 'Settings', 'New game', 'Quit']) {
    fireEvent.click(screen.getByRole('button', { name }))
  }
  expect(pressed).toEqual(['load', 'settings', 'new', 'quit'])
  expect(screen.getByRole('button', { name: 'Settings' }).title).toBe('Settings')
  expect(screen.getByRole('button', { name: 'Continue' }).getAttribute('aria-disabled')).toBe(
    'true',
  )
  rerender(
    <ContentProvider content={content}>
      <TitleScreen
        onContinue={() => pressed.push('continue')}
        onNewGame={() => {}}
        onLoad={() => {}}
        onSettings={() => {}}
        onQuit={() => {}}
      />
    </ContentProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  expect(pressed).toContain('continue')
})
