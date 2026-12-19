// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import { useState, type ReactElement, type ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  declareWar,
  fixed,
  newGame,
  provinceCost,
  warPoints,
  wholePoints,
  type GameState,
  type PeaceOffer,
} from '../sim'
import { onlyArmies, withPower, withProvince, withRelation } from '../sim/test-rules'
import { ContentProvider } from './content-context'
import { PeaceDialog } from './PeaceDialog'
import { WikiLinksProvider } from './wiki-link'

afterEach(cleanup)

const content = await loadBaseContent()
const { rules } = content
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

// Seirone at war with Aidmir, no armies anywhere, Hengara held.
const player = 'seirone'
function atWar(battles: number): GameState {
  let g = withPower(withRelation(newGame(rules, 1, player), player, 'aidmir', 20), player, 100)
  g = declareWar(onlyArmies(g, []), rules, player, 'aidmir')
  g = withProvince(g, 'hengara', { occupier: player })
  return { ...g, war: { ...g.war, wars: [{ ...g.war.wars[0]!, battles: fixed(battles) }] } }
}

/** Holds the ticked provinces as App's UI state does. */
function Ticking(
  props: Omit<Parameters<typeof PeaceDialog>[0], 'ticked' | 'onToggle' | 'onHover'>,
) {
  const [ticked, setTicked] = useState<readonly string[]>([])
  return (
    <PeaceDialog
      {...props}
      ticked={ticked}
      onToggle={(p) => setTicked((t) => (t.includes(p) ? t.filter((x) => x !== p) : [...t, p]))}
      onHover={() => {}}
    />
  )
}

function show(game: GameState, locked = false) {
  const offers: PeaceOffer[] = []
  let closed = 0
  render(
    <Ticking
      game={game}
      rules={rules}
      war="war-1"
      player={player}
      locked={locked}
      onOffer={(offer) => offers.push(offer)}
      onClose={() => closed++}
    />,
  )
  return { offers, closed: () => closed }
}

test('ticking a province and a term updates the cost and the verdict', () => {
  const g = atWar(50)
  show(g)
  const points = wholePoints(warPoints(g, rules, g.war.wars[0]!).total)
  // What taking hengara costs: twice its value.
  const value = wholePoints(provinceCost(g, rules, g.war.wars[0]!, 'hengara'))
  expect(screen.getByTestId('peace-dialog').textContent).toContain(`Cost 0 of ${points}`)
  const province = screen.getByTestId('peace-province-hengara')
  expect(province.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(province)
  expect(province.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByTestId('peace-term-reparations'))
  expect(screen.getByTestId('peace-dialog').textContent).toContain(
    `Cost ${value + 15} of ${points}`,
  )
  // No armies on either side: theirs "still stand", −10.
  expect(screen.getByTestId('peace-verdict').textContent).toBe(
    // The verdict sums the exact points and cost, then rounds down.
    `Will accept (+${wholePoints(
      warPoints(g, rules, g.war.wars[0]!).total -
        provinceCost(g, rules, g.war.wars[0]!, 'hengara') -
        fixed(25),
    )})`,
  )
  // Unticking takes it off again.
  fireEvent.click(province)
  expect(screen.getByTestId('peace-dialog').textContent).toContain(`Cost 15 of ${points}`)
})

test('Offer peace sends the ticked provinces and terms', () => {
  const { offers } = show(atWar(50))
  fireEvent.click(screen.getByTestId('peace-province-hengara'))
  fireEvent.click(screen.getByTestId('peace-term-humiliation'))
  fireEvent.click(screen.getByTestId('peace-offer'))
  expect(offers).toEqual([{ war: 'war-1', provinces: ['hengara'], terms: ['humiliation'] }])
  // A term with no captives to free is greyed and can't be ticked.
  const captives = screen.getByTestId('peace-term-returnCaptives')
  expect(captives.getAttribute('aria-disabled')).toBe('true')
  expect(captives.title).toBe('No captured commanders')
  fireEvent.click(captives)
  expect(captives.getAttribute('aria-pressed')).toBe('false')
})

test('Peace with no terms is answered by the factors: greyed while they would refuse it', () => {
  const { offers } = show(atWar(-100))
  const noTerms = screen.getByTestId('peace-no-terms')
  expect(noTerms.getAttribute('aria-disabled')).toBe('true')
  expect(noTerms.title).toMatch(/^Won't accept \(-\d+\)$/)
  fireEvent.click(noTerms)
  expect(offers).toEqual([])
  cleanup()
  const after = show(atWar(50))
  fireEvent.click(screen.getByTestId('peace-no-terms'))
  expect(after.offers).toEqual([{ war: 'war-1', provinces: [], terms: [] }])
})

test('an offer they refuse greys Offer peace with the reason', () => {
  // 40 from battles and Hengara held: short of 50, so a term can't be asked yet.
  const { offers, closed } = show(atWar(40))
  fireEvent.click(screen.getByTestId('peace-term-reparations'))
  const offer = screen.getByTestId('peace-offer')
  expect(offer.getAttribute('aria-disabled')).toBe('true')
  expect(offer.title.split('\n').at(-1)).toBe(
    'Needs 50 war points, a stalled war, or their war support at 50 or lower',
  )
  fireEvent.click(offer)
  expect(offers).toEqual([])
  fireEvent.click(screen.getByTestId('peace-close'))
  expect(closed()).toBe(1)
})

test('the dialog links the peace and war points articles', () => {
  show(atWar(60))
  const links = [...screen.getByTestId('peace-dialog').querySelectorAll('.wiki-link')].map(
    (l) => l.textContent,
  )
  expect(links).toEqual(expect.arrayContaining(['See peace', 'See war-points']))
})

test("the dialog shows the enemy's war support, and a locked one has no close button", () => {
  show(atWar(0))
  expect(screen.getByTestId('peace-their-support').textContent).toBe('Their war support: 100')
  expect(screen.getByTestId('peace-close')).toBeTruthy()
  cleanup()
  show(atWar(0), true)
  expect(screen.queryByTestId('peace-close')).toBeNull()
})

test('the dialog drags by its title bar', () => {
  show(atWar(0))
  const dialog = screen.getByTestId('peace-dialog')
  const header = dialog.querySelector('.panel-header')!
  fireEvent.pointerDown(header, { button: 0, clientX: 300, clientY: 100 })
  fireEvent.pointerMove(window, { clientX: 100, clientY: 100 })
  fireEvent.pointerUp(window, { clientX: 100, clientY: 100 })
  expect(dialog.style.translate).toMatch(/^-200px( 0px)?$/)
})

test('a row reports hover and its tick goes to onToggle', () => {
  const toggles: string[] = []
  const hovers: (string | null)[] = []
  render(
    <PeaceDialog
      game={atWar(50)}
      rules={rules}
      war="war-1"
      player={player}
      ticked={['hengara']}
      onToggle={(p) => toggles.push(p)}
      onHover={(p) => hovers.push(p)}
      onOffer={() => {}}
      onClose={() => {}}
    />,
  )
  const row = screen.getByTestId('peace-province-hengara')
  // The tick comes from the caller.
  expect(row.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(row)
  expect(toggles).toEqual(['hengara'])
  expect(row.getAttribute('aria-pressed')).toBe('true')
  fireEvent.pointerEnter(row)
  fireEvent.pointerLeave(row)
  expect(hovers).toEqual(['hengara', null])
})
