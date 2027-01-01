import { coalWanted } from './coal'
import { outsideEconomy, type CountryState, type DayFlows } from './economy-state'
import { equipmentUpkeepOf } from './equipment'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { soldierFood } from './military'
import { sailorFood } from './navy'
import { ownedBy } from './ownership'
import { perState } from './per-state'
import { addKind, provinceOutput } from './province-output'

// What a country's last day made and wanted, worked out from its provinces while no day has run.

/**
 * What `country`'s last day made and would have used at full work; before a day has run, worked out from its
 * provinces as the first day will.
 */
export function dayFlows(state: GameState, rules: GameRules, country: string): DayFlows {
  return state.countries[country]!.flows ?? firstDay(state, rules, country).flows
}

/**
 * `country` with the luxuries its last day made and wanted; before a day has run, those its first day will, so a
 * new game's forecasts have them.
 */
export function withLuxuries(state: GameState, rules: GameRules, country: string): CountryState {
  const here = state.countries[country]!
  const { made, wanted } = here.luxuriesToday
  if (here.flows !== null || made > 0 || wanted > 0) return here
  return { ...here, luxuriesToday: firstDay(state, rules, country).luxuries }
}

/** What `country`'s first day will make, use and want, from its provinces as they stand. */
const firstDay = perState((state, rules, country) => {
  const here = state.countries[country]!
  const made = { food: 0, goods: 0, minerals: 0, equipment: 0, coal: 0 }
  let eaten = soldierFood(state, rules, country) + sailorFood(state, rules, country)
  let goodsUsed = 0
  let equipment = 0
  const workshop = { minerals: 0, goods: 0 }
  const guild = { minerals: 0, luxuries: 0 }
  const kinds: Record<string, Fixed> = {}
  const luxuries = { made: 0, wanted: 0, sold: 0, bought: 0, worth: 0, kinds }
  for (const p of ownedBy(state, rules, country)) {
    if (outsideEconomy(state.provinces[p.key]!)) continue
    const o = provinceOutput(state, rules, p.key)
    made.food += o.farming
    eaten += o.eaten
    made.goods += o.goods
    made.minerals += o.minerals
    made.coal += o.coal
    goodsUsed += o.goodsWanted
    workshop.minerals += o.workshop.minerals
    workshop.goods += o.workshop.goods
    equipment += o.workshop.equipment
    guild.minerals += o.guild.minerals
    guild.luxuries += o.guild.luxuries
    luxuries.made += o.luxuries
    addKind(kinds, o.ownLuxury)
    luxuries.wanted += o.luxuriesWanted
  }
  const stock = here.stock.minerals + made.minerals
  const share = workshop.minerals > stock ? ratio(Math.max(0, stock), workshop.minerals) : ONE
  made.goods += mul(workshop.goods, share)
  made.equipment = mul(equipment, share)
  // Guilds share what the workshops leave.
  const left = Math.max(0, stock - mul(workshop.minerals, share))
  luxuries.made += mul(guild.luxuries, left >= guild.minerals ? ONE : ratio(left, guild.minerals))
  const flows: DayFlows = {
    food: { made: made.food, used: eaten },
    goods: { made: made.goods, used: goodsUsed },
    minerals: { made: made.minerals, used: workshop.minerals + guild.minerals },
    equipment: {
      made: made.equipment,
      used: roundDiv(equipmentUpkeepOf(state, rules, country), 30),
    },
    coal: { made: made.coal, used: coalWanted(state, rules, country) },
  }
  return { flows, luxuries }
})
