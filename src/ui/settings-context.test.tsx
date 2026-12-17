// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { bindingsWith, defaultSettings } from '../data/settings/settings'
import { ContentProvider } from './content-context'
import { PlayerSettingsProvider, useButtonTooltip } from './settings-context'

afterEach(cleanup)

const content = await loadBaseContent()

function Tooltip() {
  return <span data-testid="tooltip">{useButtonTooltip()('Economy', 'panel.economy')}</span>
}

test('outside a provider, tooltips show the default keys', () => {
  render(
    <ContentProvider content={content}>
      <Tooltip />
    </ContentProvider>,
  )
  expect(screen.getByTestId('tooltip').textContent).toBe('Economy (E)')
})

test("inside a provider, tooltips show the player's keys", () => {
  const player = {
    settings: defaultSettings,
    keys: { bindings: bindingsWith({ 'panel.economy': [{ key: 'k' }] }), layout: null },
    change: () => {},
    setFullscreen: () => {},
  }
  render(
    <ContentProvider content={content}>
      <PlayerSettingsProvider value={player}>
        <Tooltip />
      </PlayerSettingsProvider>
    </ContentProvider>,
  )
  expect(screen.getByTestId('tooltip').textContent).toBe('Economy (K)')
})
