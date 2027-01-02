import { dailySalaries } from './advisors'
import { coalWanted } from './coal'
import type { StockId } from './economy-rules'
import { equipmentWantedToday } from './equipment'
import {
  foodDemand,
  outsideEconomy,
  type CountryState,
  goldReceived,
  type Ledger,
  type ProvinceState,
} from './economy-state'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { taxLevelOf } from './government-rules'
import { soldierFood } from './military'
import { sailorFood } from './navy'
import { addKind, provinceOutput } from './province-output'
import { ownedBy } from './ownership'
import { serveNeeds } from './needs'

// One day of the economy for every country: each owned province's output, recomputed from scratch, then
// workshops, then food. Countries go in rules order; unowned land and provinces in revolt do nothing.

/** The day's economy for every country, before `advanceDay` moves the date. */
export function runEconomyDay(state: GameState, rules: GameRules): GameState {
  const provinces: Record<string, ProvinceState> = { ...state.provinces }
  const countries: Record<string, CountryState> = { ...state.countries }
  const equipmentWants = equipmentWantedToday(state, rules)
  for (const id of rules.countries) {
    const country = countries[id]!
    const stock: Record<StockId, Fixed> = { ...country.stock }
    const month: Ledger = structuredLedger(country.month)
    let farming = 0
    let demand = 0
    let luxuriesMade = 0
    const kinds: Record<string, Fixed> = {}
    let luxuriesWanted = 0
    let goodsWanted = 0
    let madeGoods = 0
    let mined = 0
    let dug = 0
    let goodsFirstWanted = 0
    const workshop = { minerals: 0, goods: 0, equipment: 0 }
    const guild = { minerals: 0, luxuries: 0 }

    for (const p of ownedBy(state, rules, id)) {
      const owned = state.provinces[p.key]!
      if (outsideEconomy(owned)) continue
      const o = provinceOutput(state, rules, p.key)
      stock.gold += o.tax + o.corruption - o.upkeep
      stock.minerals += o.minerals
      stock.coal += o.coal
      stock.goods += o.goods
      madeGoods += o.goods
      mined += o.minerals
      dug += o.coal
      month.gold.tax += o.tax
      month.goldIn += goldReceived('tax', o.tax)
      month.gold.corruption += o.corruption
      month.gold.upkeep -= o.upkeep
      month.minerals.mined += o.minerals
      month.coal.mined += o.coal
      month.goods.made += o.goods
      month.luxuriesMade += o.luxuries
      month.luxuriesWanted += o.luxuriesWanted
      luxuriesMade += o.luxuries
      addKind(kinds, o.ownLuxury)
      month.luxuriesOwn += o.ownLuxury?.made ?? 0
      luxuriesWanted += o.luxuriesWanted
      month.needs.luxuriesFirstWanted += mul(o.luxuriesWanted, o.market)
      goodsWanted += o.goodsWanted
      goodsFirstWanted += mul(o.goodsWanted, o.market)
      farming += o.farming
      demand += o.eaten
      workshop.minerals += o.workshop.minerals
      workshop.goods += o.workshop.goods
      workshop.equipment += o.workshop.equipment
      guild.minerals += o.guild.minerals
      guild.luxuries += o.guild.luxuries
      const here = provinces[p.key]!
      provinces[p.key] = {
        ...here,
        foodMade: here.foodMade + o.farming,
        foodEaten: here.foodEaten + o.eaten,
      }
    }

    // Workshops share whatever minerals there are, each making what its own recipe says.
    let share = ONE
    const need = workshop.minerals
    if (need > 0) {
      // Divide only a stock smaller than the day's need: a large stock times ONE would overflow.
      share = stock.minerals >= need ? ONE : roundDiv(stock.minerals * ONE, need)
    }
    const used = mul(need, share)
    const goods = mul(workshop.goods, share)
    const equipment = mul(workshop.equipment, share)
    stock.minerals -= used
    stock.goods += goods
    stock.equipment += equipment
    month.minerals.workshops -= used
    month.goods.workshops += goods
    month.equipment.workshops += equipment

    // Artisan guilds share the minerals the workshops left, for luxuries on top of their own.
    let guildShare = ONE
    if (guild.minerals > 0) {
      const left = Math.max(0, stock.minerals)
      guildShare = left >= guild.minerals ? ONE : roundDiv(left * ONE, guild.minerals)
    }
    const guildMinerals = mul(guild.minerals, guildShare)
    const guildLuxuries = mul(guild.luxuries, guildShare)
    stock.minerals -= guildMinerals
    month.minerals.guilds -= guildMinerals
    month.luxuriesMade += guildLuxuries
    luxuriesMade += guildLuxuries

    // Equipment upkeep: the regiments take what the stock holds, up to the day's want; the want is booked either way.
    const upkeepWant = equipmentWants.get(id) ?? 0
    if (upkeepWant > 0) {
      const taken = Math.min(Math.max(0, stock.equipment), upkeepWant)
      stock.equipment -= taken
      month.equipment.upkeep -= taken
      month.equipmentWanted += upkeepWant
    }

    // Needs: the people's goods from what the stock holds after the day's goods, the markets' claims first.
    const served = serveNeeds(stock.goods, goodsFirstWanted, goodsWanted - goodsFirstWanted)
    const taken = served.first + served.rest
    stock.goods -= taken
    month.goods.needs -= taken
    month.needs.goodsWanted += goodsWanted
    month.needs.goodsMet += taken
    month.needs.goodsFirstWanted += goodsFirstWanted
    month.needs.goodsFirstMet += served.first

    // Coal: a burner's armies burn what the stock holds, up to the day's want; the want is booked either way.
    const coalWant = coalWanted(state, rules, id)
    if (coalWant > 0) {
      const burned = Math.min(Math.max(0, stock.coal), coalWant)
      stock.coal -= burned
      month.coal.burned -= burned
      month.coalWanted += coalWant
    }

    // Food: the harvest in, the people's, the soldiers' and the sailors' meals out, then the store's cap.
    // What the store can't feed is shared by the three in proportion to what each wanted.
    const soldiers = soldierFood(state, rules, id)
    const sailors = sailorFood(state, rules, id)
    const wanted = demand + soldiers + sailors
    stock.food += farming - wanted
    let unmet = 0
    if (stock.food < 0) {
      unmet = -stock.food
      stock.food = 0
    }
    const shareOf = (eaten: Fixed) => (eaten === 0 ? 0 : mul(unmet, ratio(eaten, wanted)))
    const soldiersUnmet = shareOf(soldiers)
    const sailorsUnmet = shareOf(sailors)
    month.food.farming += farming
    month.food.eaten -= demand - (unmet - soldiersUnmet - sailorsUnmet)
    month.food.armies -= soldiers - soldiersUnmet
    month.food.navy -= sailors - sailorsUnmet
    month.foodUnmet += unmet
    // The cap counts every one of its people, so a province rising doesn't spoil the store.
    const cap = foodDemand(state, rules, id) * rules.economy.food.storeDays
    if (stock.food > cap) {
      month.food.spoiled -= stock.food - cap
      stock.food = cap
    }

    // Advisors are paid whatever the treasury holds.
    const salaries = dailySalaries(rules, country)
    stock.gold -= salaries
    month.gold.advisors -= salaries

    // Stability's target counts each day's tax level.
    month.taxStability += taxLevelOf(rules.government, country.taxLevel).stability
    month.days += 1

    countries[id] = {
      ...country,
      stock,
      month,
      workshopShare: share,
      guildShare,
      flows: {
        food: { made: farming, used: wanted },
        goods: { made: madeGoods + goods, used: goodsWanted },
        minerals: { made: mined, used: workshop.minerals + guild.minerals },
        equipment: { made: equipment, used: upkeepWant },
        coal: { made: dug, used: coalWant },
      },
      luxuriesToday: {
        made: luxuriesMade,
        wanted: luxuriesWanted,
        sold: 0,
        bought: 0,
        worth: 0,
        kinds,
      },
    }
  }
  return { ...state, provinces, countries }
}

/** A copy of a ledger to add to, leaving the old state alone. */
function structuredLedger(l: Ledger): Ledger {
  return {
    gold: { ...l.gold },
    imports: l.imports,
    food: { ...l.food },
    minerals: { ...l.minerals },
    coal: { ...l.coal },
    coalWanted: l.coalWanted,
    equipmentWanted: l.equipmentWanted,
    needs: { ...l.needs },
    goods: { ...l.goods },
    equipment: { ...l.equipment },
    manpower: { ...l.manpower },
    goldIn: l.goldIn,
    foodUnmet: l.foodUnmet,
    luxuriesMade: l.luxuriesMade,
    luxuriesOwn: l.luxuriesOwn,
    luxuriesWanted: l.luxuriesWanted,
    luxuriesBought: l.luxuriesBought,
    luxuriesSold: l.luxuriesSold,
    luxuriesWorth: l.luxuriesWorth,
    luxuryKinds: l.luxuryKinds,
    taxStability: l.taxStability,
    days: l.days,
    stabilityEvents: l.stabilityEvents,
  }
}
