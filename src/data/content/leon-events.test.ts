import { expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import {
  applyCommand,
  conditionHolds,
  fireEvent,
  fixed,
  monthsToDays,
  newGame,
  tasksDay,
  type GameState,
} from '../../sim'
import { monthOfTax } from '../../sim/event-effects'
import { coloniesOf } from '../../sim/faction-rules'

// Leon's events, the Expedition and the colonies' request, on the base game played as Leon.

const { rules } = await loadBaseContent()
const start = (seed = 1): GameState => newGame(rules, seed, 'leon')

const LEON_EVENTS = [
  'leon_colony_request',
  'leon_expedition',
  'leon_grievances',
  'leon_governor',
  'leon_mercian_raiders',
  'leon_muberk_demands',
  'leon_aidmir_envoys',
  'leon_colonial_fair',
]

function take(g: GameState, decision: string): GameState {
  const result = applyCommand(g, rules, 'leon', { type: 'takeDecision', decision })
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const bond = (g: GameState) => g.factions.leon!.meters.bond!.value

test("Leon's eight events load, each Leon's alone, for the player, its default the second option", () => {
  const events = rules.events.events.filter((e) => e.who?.includes('leon'))
  expect(events.map((e) => e.id).sort()).toEqual([...LEON_EVENTS].sort())
  for (const e of events) {
    expect(e.who).toEqual(['leon'])
    expect(e.weight).toBe(4)
    expect(e.cooldownMonths).toBe(36)
    expect(e.conditions).toContainEqual({ kind: 'isPlayer' })
    expect(e.defaultOption).toBe(e.options[1]!.id)
  }
  const request = events.find((e) => e.id === 'leon_colony_request')!
  expect(request.scope).toBe('province')
  expect(request.conditions).toContainEqual({ kind: 'colony' })
  expect(request.conditions).toContainEqual({ kind: 'infrastructureBelowMax' })
})

test('the colony request holds for a colony below the max level, not for the mainland', () => {
  const g = start()
  const request = rules.events.events.find((e) => e.id === 'leon_colony_request')!
  const holds = (province: string) =>
    request.conditions.every((c) => conditionHolds(g, rules, 'leon', province, c))
  expect(holds('costa_serena')).toBe(true)
  expect(holds('leon')).toBe(false)
})

test('one expedition at a time: the decision is refused while one is out', () => {
  let g = start()
  g = {
    ...g,
    countries: {
      ...g.countries,
      leon: {
        ...g.countries.leon!,
        stock: { ...g.countries.leon!.stock, gold: fixed(500), equipment: fixed(50) },
      },
    },
  }
  const out = take(g, 'leon_expedition')
  const leon = out.countries.leon!
  expect(leon.stock.gold).toBe(fixed(450))
  expect(leon.stock.equipment).toBe(fixed(40))
  expect(leon.flags).toContain('expedition_out')
  expect(leon.tasks.map((t) => t.task)).toEqual(['expedition'])
  const again = applyCommand(out, rules, 'leon', {
    type: 'takeDecision',
    decision: 'leon_expedition',
  })
  expect(again.ok).toBe(false)
  // Too little equipment: refused.
  const bare = {
    ...g,
    countries: {
      ...g.countries,
      leon: { ...g.countries.leon!, stock: { ...g.countries.leon!.stock, equipment: fixed(9) } },
    },
  }
  const refused = applyCommand(bare, rules, 'leon', {
    type: 'takeDecision',
    decision: 'leon_expedition',
  })
  expect(refused.ok ? null : refused.refusal.reason).toBe('ui.event.needEquipment')
})

test('the expedition returns after 12 months with one of its three outcomes', () => {
  const seen = new Map<string, GameState>()
  for (let seed = 1; seed <= 60 && seen.size < 3; seed++) {
    let g = start(seed)
    g = {
      ...g,
      countries: {
        ...g.countries,
        leon: {
          ...g.countries.leon!,
          stock: { ...g.countries.leon!.stock, gold: fixed(500), equipment: fixed(50) },
        },
      },
    }
    const out = take(g, 'leon_expedition')
    const until = out.countries.leon!.tasks[0]!.until
    expect(until).toBe(out.day + monthsToDays(rules, 12))
    const back = tasksDay({ ...out, day: until }, rules)
    expect(back.countries.leon!.flags).not.toContain('expedition_out')
    expect(back.countries.leon!.tasks).toEqual([])
    const notice = back.countries.leon!.pending.at(-1)!
    expect(notice).toMatchObject({ kind: 'notice', notice: 'taskDone', task: 'expedition' })
    const outcome = (notice as { outcome?: string }).outcome!
    const gold = back.countries.leon!.stock.gold - out.countries.leon!.stock.gold
    const moved = bond(back) - bond(out)
    if (outcome === 'best') {
      expect(gold).toBe(fixed(200))
      expect(moved).toBe(fixed(8))
    } else if (outcome === 'normal') {
      expect(gold).toBe(fixed(80))
      expect(moved).toBe(fixed(2))
    } else {
      expect(outcome).toBe('worst')
      expect(gold).toBe(0)
      expect(moved).toBe(fixed(-5))
    }
    seen.set(outcome, back)
  }
  expect([...seen.keys()].sort()).toEqual(['best', 'normal', 'worst'])
})

test("the waiting Expedition event can't send a second expedition once the decision sent one", () => {
  let g = start()
  g = {
    ...g,
    countries: {
      ...g.countries,
      leon: {
        ...g.countries.leon!,
        stock: { ...g.countries.leon!.stock, gold: fixed(500), equipment: fixed(50) },
      },
    },
  }
  g = fireEvent(g, rules, 'leon', 'leon_expedition', null)
  const waiting = g.countries.leon!.pending.find((p) => p.kind === 'event')!
  const out = take(g, 'leon_expedition')
  const send = applyCommand(out, rules, 'leon', {
    type: 'answerEvent',
    instance: waiting.instance,
    option: 'send',
  })
  expect(send.ok ? null : send.refusal.reason).toBe('event.leon_expedition.blocked')
  // Staying home still answers it.
  const stay = applyCommand(out, rules, 'leon', {
    type: 'answerEvent',
    instance: waiting.instance,
    option: 'stay',
  })
  expect(stay.ok).toBe(true)
})

test('Invest in the colonies: two months of tax for +5 bond, every 12 months, while Leon holds a colony', () => {
  const decision = rules.decisions.find((d) => d.id === 'leon_invest_in_colonies')!
  expect(decision.who).toEqual(['leon'])
  expect(decision.cooldownMonths).toBe(12)
  expect(decision.conditions).toEqual([{ kind: 'isPlayer' }, { kind: 'colony' }])
  let g = start()
  g = {
    ...g,
    countries: {
      ...g.countries,
      leon: { ...g.countries.leon!, stock: { ...g.countries.leon!.stock, gold: fixed(500) } },
    },
  }
  const tax = monthOfTax(g, rules, 'leon')
  const taken = take(g, 'leon_invest_in_colonies')
  expect(taken.countries.leon!.stock.gold).toBe(fixed(500) - 2 * tax)
  expect(bond(taken)).toBe(bond(g) + fixed(5))
  // Taken again within the 12 months: refused.
  const again = applyCommand(taken, rules, 'leon', {
    type: 'takeDecision',
    decision: 'leon_invest_in_colonies',
  })
  expect(again.ok ? null : again.refusal.reason).toBe('ui.decision.cooldown')
  // No colonies left: refused.
  const lost = { ...g, provinces: { ...g.provinces } }
  for (const p of coloniesOf(g, rules, 'leon'))
    lost.provinces[p] = { ...lost.provinces[p]!, owner: 'aidmir' }
  const none = applyCommand(lost, rules, 'leon', {
    type: 'takeDecision',
    decision: 'leon_invest_in_colonies',
  })
  expect(none.ok ? null : none.refusal.reason).toBe('ui.decision.conditions')
})
