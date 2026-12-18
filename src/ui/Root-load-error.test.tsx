// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { memorySaves } from '../../tests/support/memory-saves'
import { memorySettings } from '../../tests/support/memory-settings'
import { Root } from './Root'

// Should checking the pack ever throw (a bug, not a broken file), the player must see the error screen
// instead of the loading screen forever. The loader is faked here to throw.
vi.mock('../data/content/load-content', () => ({
  loadContent: () => {
    throw new Error('something unexpected')
  },
}))

afterEach(cleanup)

test('an error thrown while checking the pack reaches the error screen', async () => {
  render(
    <Root
      savesApi={memorySaves()}
      settingsApi={memorySettings()}
      windowApi={{
        toggleFullscreen: () => {},
        setFullscreen: () => {},
        onFullscreenChange: () => () => {},
        quit: () => {},
      }}
      contentApi={{ loadBasePack: () => Promise.resolve({}) }}
      AppComponent={() => <div data-testid="app" />}
    />,
  )
  const error = await screen.findByTestId('error-screen')
  expect(error.textContent).toContain('something unexpected')
})
