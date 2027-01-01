// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import type { GameState } from '../sim'
import { ContentProvider } from './content-context'
import { FactionSelect } from './FactionSelect'
import type { MapViewProps } from './MapView'

afterEach(cleanup)

const content = await loadBaseContent()
const idOf = (country: string) =>
  content.map.provinces.find((p) => p.owner === country && p.kind === 'land')!.id

let mapProps: MapViewProps
function StubMap(props: MapViewProps) {
  mapProps = props
  return <div data-testid="map" />
}

function open() {
  const played: GameState[] = []
  let back = 0
  render(
    <ContentProvider content={content}>
      <FactionSelect
        content={content}
        MapComponent={StubMap}
        onPlay={(s) => played.push(s)}
        onBack={() => back++}
      />
    </ContentProvider>,
  )
  return { played, back: () => back }
}

const summary = () => screen.getByTestId('faction-summary')

test('Seirone is chosen at first, and Journeyman', () => {
  open()
  expect(summary().querySelector('h2')!.textContent).toBe('Seirone')
  expect(mapProps.mapMode).toBe('factionSelect')
  expect(mapProps.picked.has(idOf('seirone'))).toBe(true)
  expect(screen.getByRole('button', { name: 'Journeyman' }).getAttribute('aria-pressed')).toBe(
    'true',
  )
  expect(screen.getByRole('button', { name: 'Novice' }).title).toBe('Novice: production +20%')
})

test('clicking an unplayable country changes nothing; a playable one chooses it', () => {
  open()
  act(() => mapProps.onProvinceClick(idOf('eccitia')))
  expect(summary().querySelector('h2')!.textContent).toBe('Seirone')
  act(() => mapProps.onProvinceClick(idOf('leon')))
  expect(summary().querySelector('h2')!.textContent).toBe('Leon')
  expect(mapProps.picked.has(idOf('leon'))).toBe(true)
  expect(mapProps.picked.has(idOf('seirone'))).toBe(false)
})

test('Play starts the chosen country at the chosen difficulty', () => {
  const { played } = open()
  act(() => mapProps.onProvinceClick(idOf('leon')))
  fireEvent.click(screen.getByRole('button', { name: 'Expert' }))
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  expect(played).toHaveLength(1)
  expect(played[0]!.player).toBe('leon')
  expect(played[0]!.difficulty).toBe('expert')
  expect(played[0]!.ai).toBe(true)
})

test('choosing another country changes its stars and its reasons', () => {
  open()
  expect(summary().textContent).toContain('How hard the start is: ★☆☆')
  act(() => mapProps.onProvinceClick(idOf('leon')))
  expect(summary().textContent).toContain('How hard the start is: ★★★')
  const reasons = () =>
    [...summary().querySelectorAll('.start-reasons li')].map((li) => li.textContent)
  const leon = reasons()
  expect(leon).toHaveLength(7)
  expect(leon[0]).toBe('− May break away: 16 provinces')
  expect(leon[4]).toBe('+ Large: 32 provinces')
  // Every harder line, then every easier one, and all above the goal.
  expect(leon.map((line) => line!.slice(0, 2)).join('')).toBe('− − − − + + + ')
  const text = summary().textContent!
  expect(text.indexOf(leon.at(-1)!)).toBeLessThan(text.indexOf('Goal: '))
  // The difficulty level is another matter.
  fireEvent.click(screen.getByRole('button', { name: 'Master' }))
  expect(reasons()).toEqual(leon)
})

test('Back returns to the title', () => {
  const { back } = open()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(back()).toBe(1)
})
