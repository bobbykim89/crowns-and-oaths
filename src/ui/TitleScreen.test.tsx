// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { TitleScreen } from './TitleScreen'

afterEach(cleanup)

const content = await loadBaseContent()

test('New game and Quit press; Continue, Load and Settings wait for Phase 14', () => {
  const pressed: string[] = []
  render(
    <ContentProvider content={content}>
      <TitleScreen onNewGame={() => pressed.push('new')} onQuit={() => pressed.push('quit')} />
    </ContentProvider>,
  )
  for (const name of ['Continue', 'Load', 'Settings', 'New game', 'Quit']) {
    fireEvent.click(screen.getByRole('button', { name }))
  }
  expect(pressed).toEqual(['new', 'quit'])
  expect(screen.getByRole('button', { name: 'Load' }).title).toBe('Load — Coming in Phase 14')
})
