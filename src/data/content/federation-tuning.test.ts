import { expect, test } from 'vitest'
import {
  advanceDay,
  applyCommand,
  defaultChoice,
  fixed,
  newGame,
  toNumber,
  type GameEvent,
  type GameRules,
  type GameState,
} from '../../sim'
import { loadBaseContent } from '../../../tests/support/base-content'

// The Federation held by answering its members: Seirone played headless (the AI off) for 10 years, its pending
// events answered by a policy and no bribes paid, with all four members kept in. `pnpm test` runs seed 1;
// `pnpm test:soak` (SOAK=1) seeds 1-3.

const { rules: base } = await loadBaseContent()
const SOAK = process.env.SOAK === '1'
const SEEDS = SOAK ? [1, 2, 3] : [1]
const YEAR = 365
const FEDERATION_TASKS = ['sarga_pirates', 'serf_rebellion', 'overseas_raid']

/** The base rules with no member ever leaving, and the Federation's tasks met (at their end) or never met. */
function tuned(tasks: 'met' | 'failed'): GameRules {
  const factions = {
    ...base.factions,
    meters: Object.fromEntries(
      Object.entries(base.factions.meters).map(([faction, meters]) => [
        faction,
        meters.map((m) => ({
          ...m,
          triggers: m.triggers.map((t) => (t.kind === 'memberLeaves' ? { ...t, chance: 0 } : t)),
        })),
      ]),
    ),
  }
  const never = { kind: 'dominance' as const, touching: 'seirone', atLeast: fixed(101) }
  const condition = tasks === 'met' ? { kind: 'wait' as const } : never
  return {
    ...base,
    factions,
    events: {
      ...base.events,
      tasks: base.events.tasks.map((t) =>
        FEDERATION_TASKS.includes(t.id) ? { ...t, condition } : t,
      ),
    },
  }
}

/** The Federation's own six events (not the yearly Council). */
const SIX = [
  'federation_financial_problem',
  'federation_pirate_problems',
  'federation_stop_slave_trade',
  'federation_harsh_winter',
  'federation_serf_rebellion',
  'federation_overseas_slave_trade',
]
const federationEvent = (e: GameEvent) => SIX.includes(e.id)

/**
 * `days` of Seirone answering each pending event: a Federation event by `help` (`ban` for the slave trade) or by
 * `refuse`, any other by its default, falling back as another country would when it can't take that. Its Dominance
 * each day.
 */
function play(rules: GameRules, seed: number, answer: 'help' | 'refuse', days: number): number[] {
  let g: GameState = newGame(rules, seed, 'seirone')
  const dominance: number[] = []
  const end = g.day + days
  while (g.day < end) {
    g = advanceDay(g, rules)
    for (const p of g.countries.seirone!.pending) {
      if (p.kind !== 'event') continue
      const event = rules.events.events.find((e) => e.id === p.event)!
      const wanted = federationEvent(event)
        ? event.options.find((o) => (answer === 'help' ? o.id !== 'refuse' : o.id === 'refuse'))!
        : event.options.find((o) => o.id === event.defaultOption)!
      const options = [wanted.id, defaultChoice(g, rules, 'seirone', event, p.targets).id]
      for (const option of options) {
        const result = applyCommand(g, rules, 'seirone', {
          type: 'answerEvent',
          instance: p.instance,
          option,
        })
        if (result.ok) {
          g = result.state
          break
        }
      }
    }
    dominance.push(toNumber(g.factions.seirone!.meters.federationDominance!.value))
  }
  return dominance
}

test.each(SEEDS)(
  'seed %i: helping and meeting the tasks raises Dominance over 10 years',
  (seed) => {
    const year10 = play(tuned('met'), seed, 'help', 10 * YEAR).at(-1)!
    console.log(`seed ${seed}: helping, tasks met: Dominance ${year10} at year 10`)
    expect(year10).toBeGreaterThan(50)
  },
  300_000,
)

// At the spec's pace (an event every 3-4 months) a failed task takes back all its help gave, and the other helps
// can't quite outrun the drift: helping but failing every task holds Dominance for years, not for good, at least
// 25 over the first 4 (27 on seed 3). (Holding it for 10 years took an event about every 2.5 months.)
test.each(SEEDS)(
  'seed %i: helping but failing the tasks holds it 4 years',
  (seed) => {
    const days = play(tuned('failed'), seed, 'help', 10 * YEAR)
    const lowest = Math.min(...days.slice(0, 4 * YEAR))
    console.log(
      `seed ${seed}: helping, tasks failed: lowest ${lowest} in 4 years, Dominance ${days.at(-1)} at year 10`,
    )
    expect(lowest).toBeGreaterThanOrEqual(25)
  },
  300_000,
)

test.each(SEEDS)(
  'seed %i: ignoring the members loses it within 2 years',
  (seed) => {
    const days = play(tuned('failed'), seed, 'refuse', 2 * YEAR)
    const below = days.findIndex((d) => d < 30)
    console.log(`seed ${seed}: refusing: Dominance first below 30 on day ${below}`)
    expect(below).toBeGreaterThanOrEqual(0)
  },
  300_000,
)
