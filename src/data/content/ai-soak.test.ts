import { expect, test } from 'vitest'
import {
  advanceDay,
  cedeProvince,
  coalitionDay,
  factionOf,
  newGame,
  relationOf,
  truceBetween,
  type GameState,
} from '../../sim'
import { loadBaseContent } from '../../../tests/support/base-content'

// The living world, headless: no player, every country played by the AI. `pnpm test` runs ten years of one
// seed; `pnpm test:soak` (SOAK=1) runs fifty years of three.

const { rules } = await loadBaseContent()
const SOAK = process.env.SOAK === '1'
const YEARS = SOAK ? 50 : 10
const SEEDS = SOAK ? [1, 2, 3] : [1]

interface WarSeen {
  id: string
  since: number
  end: number | null
}

interface Run {
  state: GameState
  wars: Map<string, WarSeen>
  /** Wars declared while a truce stood between their leaders the day before. */
  underTruce: number
}

/** `years` of the base game from `seed`, every war's start and end noted. */
function run(seed: number, years: number): Run {
  let state = newGame(rules, seed, null, { ai: true })
  const wars = new Map<string, WarSeen>()
  let underTruce = 0
  for (let day = 0; day < years * 365; day++) {
    const before = state
    state = advanceDay(state, rules)
    for (const war of state.war.wars) {
      if (wars.has(war.id)) continue
      wars.set(war.id, { id: war.id, since: war.since, end: null })
      if (truceBetween(before, war.attacker, war.defender) !== null) underTruce++
    }
    const live = new Set(state.war.wars.map((w) => w.id))
    for (const seen of wars.values())
      if (seen.end === null && !live.has(seen.id)) seen.end = state.day
  }
  return { state, wars, underTruce }
}

/** The longest war's years, a war still running counted to the last day. */
const longestWarYears = (r: Run) =>
  Math.max(0, ...[...r.wars.values()].map((w) => ((w.end ?? r.state.day) - w.since) / 365))

test.each(SEEDS)(
  'seed %i: AIs fight each other and every war ends',
  (seed) => {
    const r = run(seed, YEARS)
    expect(r.wars.size).toBeGreaterThanOrEqual(3)
    expect(longestWarYears(r)).toBeLessThanOrEqual(15)
    expect(r.underTruce).toBe(0)
    expect(r.state.log.some((e) => e.kind === 'peace')).toBe(true)
  },
  600_000,
)

test('the same seed gives the same world log', () => {
  expect(run(1, 2).state.log).toEqual(run(1, 2).state.log)
}, 60_000)

test('the coalition forms against Aidmir when it takes Kush land', () => {
  // Three provinces the Kush kingdoms started with, taken by Aidmir.
  const kush = rules.countries.filter((c) => factionOf(rules, c) === 'kush')
  const taken = rules.provinces
    .filter((p) => kush.includes(rules.start.owners[p.key] ?? ''))
    .map((p) => p.key)
  const g = newGame(rules, 1, null)
  const two = taken.slice(0, 2).reduce((s, p) => cedeProvince(s, rules, p, 'aidmir'), g)
  expect(coalitionDay(two, rules).factions.aidmir!.coalition).toBe(false)
  const three = cedeProvince(two, rules, taken[2]!, 'aidmir')
  const after = coalitionDay(three, rules)
  expect(after.factions.aidmir!.coalition).toBe(true)
  const loser = rules.start.owners[taken[2]!]!
  expect(relationOf(after, loser, 'aidmir')).toBeLessThan(relationOf(three, loser, 'aidmir'))
})
