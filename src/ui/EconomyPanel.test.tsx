// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { EconomyPanel } from './EconomyPanel'
import { WikiLinksProvider } from './wiki-link'

afterEach(cleanup)

const content = await loadBaseContent()
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>
        <WikiLinksProvider value={{ title: (id) => id, open: () => {} }}>
          {children}
        </WikiLinksProvider>
      </ContentProvider>
    ),
  })

const villeas = {
  key: 'villeas',
  name: 'Villeas',
  people: '150,000',
  status: 'Integrating: 7 of 18 months',
}

test('a row selects its province', () => {
  const selected: string[] = []
  render(
    <EconomyPanel
      nonCores={[villeas]}
      onSelectProvince={(key) => selected.push(key)}
      onClose={() => {}}
    />,
  )
  const row = screen.getByTestId('economy-non-core')
  expect(row.textContent).toContain('Villeas')
  expect(row.textContent).toContain('150,000')
  expect(row.textContent).toContain('Integrating: 7 of 18 months')
  fireEvent.click(row)
  expect(selected).toEqual(['villeas'])
})

test('with no non-cores it says every province is a core', () => {
  render(<EconomyPanel nonCores={[]} onSelectProvince={() => {}} onClose={() => {}} />)
  expect(screen.getByTestId('economy-panel').textContent).toContain('Every province is a core.')
  expect(screen.queryByTestId('economy-non-core')).toBeNull()
})
