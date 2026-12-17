// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { newGame, type GameState } from '../sim'
import { ContentProvider } from './content-context'
import { SummaryScreen } from './SummaryScreen'

afterEach(cleanup)

const content = await loadBaseContent()

function show(game: GameState) {
  let back = 0
  render(
    <ContentProvider content={content}>
      <SummaryScreen game={game} onBack={() => back++} />
    </ContentProvider>,
  )
  return () => back
}

test("the summary shows the player's country, its goal and its four groups, and goes back to the title", () => {
  const back = show(newGame(content.rules, 1, 'seirone'))
  const summary = screen.getByTestId('summary-screen')
  expect(summary.querySelector('h1')!.textContent).toBe('The campaign is over')
  expect(summary.textContent).toContain('Seirone')
  expect(summary.textContent).toContain(content.text.t('faction.seirone.goal'))
  expect([...summary.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
    'Then and now',
    'Realm',
    'War',
    'Sea',
    'Fate',
  ])
  fireEvent.click(screen.getByRole('button', { name: 'Back to title' }))
  expect(back()).toBe(1)
})

test('a fallen realm with no land and no ruler still shows its record', () => {
  const g = newGame(content.rules, 1, 'mercia')
  const provinces = Object.fromEntries(
    Object.entries(g.provinces).map(([k, p]) => [
      k,
      p.owner === 'mercia' ? { ...p, owner: 'leon' } : p,
    ]),
  )
  show({
    ...g,
    provinces,
    countries: { ...g.countries, mercia: { ...g.countries.mercia!, dynasty: null } },
    campaign: { fallen: true, yearEnd: 'ahead' },
  })
  expect(screen.getByTestId('summary-screen').querySelector('h1')!.textContent).toBe(
    'The realm has fallen',
  )
  expect(screen.getByText('Fate')).toBeTruthy()
})
