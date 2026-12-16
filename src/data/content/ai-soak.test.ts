import { expect, test } from 'vitest'
import {
  advanceDay,
  cedeProvince,
  coalitionDay,
  factionOf,
  fleetsOf,
  fromDayNumber,
  navySpending,
  nearestFriendlyPort,
  newGame,
  outsideEconomy,
  ownedBy,
  PIRATES,
  pirateWaters,
  relationOf,
  truceBetween,
  upkeepOf,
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
  /** The first day. */
  start: number
  state: GameState
  wars: Map<string, WarSeen>
  /** Wars declared while a truce between their leaders still stood, past the day it ends. */
  underTruce: number
  /**
   * Each country's longest run of days in debt (gold below 0) while it earns tax and pays for regiments,
   * commanders, advisors or warships, the costs the AI controls. Debt with all its land in revolt or occupied,
   * or from fleets alone that have no port they can reach (the rules shed ships only in port), doesn't count.
   */
  debtDays: Map<string, number>
  /** On how many 1sts of the month each country had a fleet, and on how many of those one was out of port. */
  armed: Map<string, number>
  fleetsOut: Map<string, number>
  /** The days on which a Mercian raid had taken from someone this month. */
  merciaRaids: number[]
  /** Pirate fleets that appeared in a zone of an AI country's sea route. */
  piratesOnRoutes: number
  /** The first day a country of each faction owned a trade route. */
  firstRoute: Map<string, number>
  /** Treaties signed among the AIs (no embassies or embargoes), with the day each appeared. */
  treatiesSigned: number[]
  /** Countries in debt with no income still paying for regiments or commanders after a month (a think). */
  spendingBroke: Set<string>
}

/** `years` of the base game from `seed`, every war's start and end noted. */
function run(seed: number, years: number): Run {
  let state = newGame(rules, seed, null, { ai: true })
  const start = state.day
  const wars = new Map<string, WarSeen>()
  let underTruce = 0
  const debtDays = new Map<string, number>()
  const spendingBroke = new Set<string>()
  const paying = new Map<string, number>()
  const inDebt = new Map<string, number>()
  const firstRoute = new Map<string, number>()
  const treatiesSigned: number[] = []
  const treatyKey = (t: GameState['diplomacy']['treaties'][number]) =>
    `${t.kind}:${t.from}:${t.to}:${t.since}`
  const seenTreaties = new Set(state.diplomacy.treaties.map(treatyKey))
  const armed = new Map<string, number>()
  const fleetsOut = new Map<string, number>()
  const merciaRaids: number[] = []
  let piratesOnRoutes = 0
  const seenPirates = new Set<string>()
  for (let day = 0; day < years * 365; day++) {
    const before = state
    state = advanceDay(state, rules)
    for (const war of state.war.wars) {
      if (wars.has(war.id)) continue
      wars.set(war.id, { id: war.id, since: war.since, end: null })
      // A truce ends on its `until` day: a war declared that day breaks none.
      const truce = truceBetween(before, war.attacker, war.defender)
      if (truce !== null && truce.until > state.day) underTruce++
    }
    const live = new Set(state.war.wars.map((w) => w.id))
    for (const seen of wars.values())
      if (seen.end === null && !live.has(seen.id)) seen.end = state.day
    for (const route of state.trade.routes) {
      const faction = factionOf(rules, route.owner)
      if (faction !== null && !firstRoute.has(faction)) firstRoute.set(faction, state.day)
    }
    for (const t of state.diplomacy.treaties) {
      const key = treatyKey(t)
      if (seenTreaties.has(key)) continue
      seenTreaties.add(key)
      if (t.kind !== 'embassy' && t.kind !== 'embargo') treatiesSigned.push(state.day)
    }
    if (fromDayNumber(rules.calendar, state.day).day === 1) {
      const fleets = Object.values(state.navy.fleets)
      for (const country of new Set(fleets.map((f) => f.country)))
        armed.set(country, (armed.get(country) ?? 0) + 1)
      for (const country of new Set(fleets.filter((f) => !f.docked).map((f) => f.country)))
        fleetsOut.set(country, (fleetsOut.get(country) ?? 0) + 1)
    }
    const raided = Object.values(state.navy.raided)
    if (raided.some((r) => r.country === 'mercia' && r.took.length > 0)) merciaRaids.push(state.day)
    const pirates = Object.values(state.navy.fleets).filter(
      (f) => f.country === PIRATES && !seenPirates.has(f.id),
    )
    if (pirates.length > 0) {
      const waters = new Set(pirateWaters(state, rules).map((w) => w.zone))
      for (const f of pirates) {
        seenPirates.add(f.id)
        if (waters.has(f.place)) piratesOnRoutes++
      }
    }
    for (const [country, c] of Object.entries(state.countries)) {
      const army = upkeepOf(state, rules, country) > 0
      // Warships count, unless all it pays for is fleets at sea with no port they can reach to be shed.
      const navy = () => {
        if (navySpending(state, rules, country) === 0) return false
        const fleets = fleetsOf(state, country)
        const stranded = fleets.every(
          (f) => !f.docked && nearestFriendlyPort(state, rules, f) === null,
        )
        return !(fleets.length > 0 && stranded && (state.navy.admirals[country] ?? []).length === 0)
      }
      const advisors = Object.keys(c.advisors).length > 0
      const earning = ownedBy(state, rules, country).some(
        (p) => !outsideEconomy(state.provinces[p.key]!),
      )
      if (c.stock.gold >= 0 || !army) paying.set(country, 0)
      else {
        const broke = earning ? 0 : (paying.get(country) ?? 0) + 1
        paying.set(country, broke)
        if (broke > 31) spendingBroke.add(country)
      }
      if (c.stock.gold >= 0 || !earning || !(army || advisors || navy())) {
        inDebt.set(country, 0)
        continue
      }
      const days = (inDebt.get(country) ?? 0) + 1
      inDebt.set(country, days)
      if (days > (debtDays.get(country) ?? 0)) debtDays.set(country, days)
    }
  }
  return {
    start,
    state,
    wars,
    underTruce,
    debtDays,
    spendingBroke,
    firstRoute,
    treatiesSigned,
    armed,
    fleetsOut,
    merciaRaids,
    piratesOnRoutes,
  }
}

const runs = new Map<number, Run>()
/** The soak's run of `seed`, run once for every test that reads it. */
function soak(seed: number): Run {
  let r = runs.get(seed)
  if (!r) runs.set(seed, (r = run(seed, YEARS)))
  return r
}

/** The longest war's years, a war still running counted to the last day. */
const longestWarYears = (r: Run) =>
  Math.max(0, ...[...r.wars.values()].map((w) => ((w.end ?? r.state.day) - w.since) / 365))

test.each(SEEDS)(
  'seed %i: AIs fight each other and every war ends',
  (seed) => {
    const r = soak(seed)
    expect(r.wars.size).toBeGreaterThanOrEqual(3)
    expect(longestWarYears(r)).toBeLessThanOrEqual(15)
    expect(r.underTruce).toBe(0)
    expect(r.state.log.some((e) => e.kind === 'peace')).toBe(true)
    // One with no income sheds its regiments and commanders at its next think.
    expect([...r.spendingBroke]).toEqual([])
  },
  600_000,
)

test.each(SEEDS)(
  'seed %i: AIs keep out of lasting debt, trade and sign treaties',
  (seed) => {
    const r = soak(seed)
    // No country earning tax stays in debt a year running while it pays for regiments, commanders or advisors.
    const debtors = [...r.debtDays].filter(([, days]) => days > 365)
    expect(debtors).toEqual([])
    // A country of each great faction opens a route within 5 years.
    const late = ['aidmir', 'seirone', 'leon', 'mercia', 'muberk', 'kush'].filter(
      (f) => (r.firstRoute.get(f) ?? Infinity) > r.start + 5 * 365,
    )
    expect(late).toEqual([])
    // Treaties are signed among them: 5 in 20 years, 1 in the default 10.
    const signed = r.treatiesSigned.filter((day) => day <= r.start + 20 * 365).length
    expect(signed).toBeGreaterThanOrEqual(YEARS >= 20 ? 5 : 1)
  },
  600_000,
)

test.each(SEEDS)(
  'seed %i: AI navies sail, Mercia raids and pirates find AI routes',
  (seed) => {
    const r = soak(seed)
    // Leon and Mercia keep a navy a year or more, and while they have one a fleet is out of port on at least
    // half of the 1sts of the month. (A navy lost isn't always rebuilt: ships need equipment.)
    const rare = ['leon', 'mercia'].filter((c) => {
      const months = r.armed.get(c) ?? 0
      return months < 12 || (r.fleetsOut.get(c) ?? 0) * 2 < months
    })
    expect(rare).toEqual([])
    // Every full 5 years of the run, Mercia raids someone.
    const windows = Math.floor(YEARS / 5)
    const quiet = Array.from({ length: windows }, (_, i) => r.start + i * 5 * 365).filter(
      (from) => !r.merciaRaids.some((day) => day >= from && day < from + 5 * 365),
    )
    expect(quiet).toEqual([])
    // Pirates find the AI countries' sea routes.
    expect(r.piratesOnRoutes).toBeGreaterThan(0)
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
