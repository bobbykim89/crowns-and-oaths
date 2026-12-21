// @vitest-environment jsdom
import { cleanup, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { fleetsOf, navalBattleDay, newGame } from '../sim'
import { addFleet, withWar } from '../sim/test-rules'
import { ContentProvider } from './content-context'
import { navalBattleView } from './fleet-view'
import { NavalBattlePanel } from './NavalBattlePanel'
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

test("each side lists its power's factors on the panel", () => {
  let g = withWar(newGame(content.rules, 1, 'seirone'), ['seirone'], ['leon'])
  const zone = fleetsOf(g, 'seirone')[0]!.place
  g = addFleet(g, content.rules, 'fleet-901', 'seirone', zone, ['caravel', 'caravel'], 'torvik')
  g = addFleet(g, content.rules, 'fleet-902', 'leon', zone, ['caravel'], 'leon')
  g = {
    ...g,
    navy: {
      ...g.navy,
      battles: {
        'naval-battle-1': {
          id: 'naval-battle-1',
          zone,
          day: 1,
          attacker: { fleets: ['fleet-901'], startHull: 0, lostHull: 0, sunk: 0, brought: {} },
          defender: { fleets: ['fleet-902'], startHull: 0, lostHull: 0, sunk: 0, brought: {} },
          joining: [],
          last: null,
        },
      },
    },
  }
  g = navalBattleDay(g, content.rules, new Set())
  const view = navalBattleView(g, content.rules, 'naval-battle-1', content.text)!
  render(
    <NavalBattlePanel
      view={view}
      onSelectFleet={() => {}}
      onSelectPlace={() => {}}
      onClose={() => {}}
    />,
  )
  const [attacker] = screen.getAllByTestId('naval-power-lines')
  const lines = [...attacker!.querySelectorAll('li')].map((li) => li.textContent)
  expect(lines).toEqual(view.attacker.powerLines)
  expect(lines[0]).toMatch(/^Ships /)
  expect(lines.at(-1)).toMatch(/^= [\d.]+$/)
})
