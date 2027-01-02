import { addBuilding, fitStaff, fullStaff, hiredIn, hiringFactor } from './classes'
import { dayFlows } from './first-day'
import { equipmentInSurplus, shortOfEquipment, shortOfFood, spareOf, wantOf } from './market'
import { incomeOf, neighboursOf, otherBills, rivalThreat } from './ai-armies'
import { bestRouteValues, luxuryMarket, partners, sellsNow } from './ai-route-value'
import { AREAS, profileOf, rivalOf } from './ai-rules'
import { available, importRoom, importsLast } from './ai-savings'
import { strengthOf } from './ai-strength'
import { commandCost, commandRefusal, type BuildCommand, type Command } from './commands'
import { type CountryState, ledgerChange, outsideEconomy } from './economy-state'
import { equipmentUpkeepOf } from './equipment'
import { fixed, mul, mulWide, ONE, ratio, roundDiv, type Fixed } from './fixed'
import { needsMet } from './needs'
import type { GameRules, GameState } from './game'
import { isDormant } from './faction-rules'
import { ownedBy } from './ownership'
import { provinceOutput, type ProvinceOutput } from './province-output'
import { effectsIn } from './research'
import { projectState } from './research-commands'
import { RESEARCH_CATEGORIES, type ResearchCategory } from './research-rules'
import { newRoute } from './forecast'
import { merchantsOf, monthlyCapacity, routeBlock } from './trade'

// The AI's economy: the settings it keeps (tax level, research) and, one a think, what it builds, hires and
// trades.

/** The tax level `country` wants: high from `highFrom` stability with none of its land in revolt, low below `lowBelow`, else moderate. */
export function wantedTaxLevel(state: GameState, rules: GameRules, country: string): string {
  const tax = rules.ai.economy.tax
  const stability = state.countries[country]!.stability
  if (stability < tax.lowBelow) return tax.low
  const inRevolt = ownedBy(state, rules, country).some((p) => state.provinces[p.key]!.revolt)
  return stability >= tax.highFrom && !inRevolt ? tax.high : tax.moderate
}

/**
 * The categories `country` researches: its profile's, military while a reachable rival is stronger, and commerce
 * while its workshops and guilds use more minerals than it mines.
 */
function researchCategories(
  state: GameState,
  rules: GameRules,
  country: string,
): ResearchCategory[] {
  const wanted = new Set(profileOf(state, rules, country).research)
  if (rivalThreat(state, rules, country) > strengthOf(state, rules, [country]))
    wanted.add('military')
  const { made, used } = dayFlows(state, rules, country).minerals
  if (used > made) wanted.add('commerce')
  return RESEARCH_CATEGORIES.filter((c) => wanted.has(c))
}

/** The cheapest open project in `category` for `country` (ties in data order), or null. */
function cheapestOpen(
  state: GameState,
  rules: GameRules,
  country: string,
  category: ResearchCategory,
): string | null {
  let best: { id: string; cost: number } | null = null
  for (const p of rules.research.projects) {
    if (p.category !== category || projectState(state, rules, country, p.id) !== 'open') continue
    if (best === null || p.cost < best.cost) best = { id: p.id, cost: p.cost }
  }
  return best?.id ?? null
}

/**
 * The settings a think keeps, outside its actions: the tax level when it differs from the wanted one, and a
 * pick in each research category it works in that has no active project. None for a country without land.
 */
export function settingMoves(state: GameState, rules: GameRules, country: string): Command[] {
  const here = state.countries[country]
  if (!here || isDormant(state, rules, country) || ownedBy(state, rules, country).length === 0)
    return []
  const moves: Command[] = []
  const level = wantedTaxLevel(state, rules, country)
  if (level !== here.taxLevel) moves.push({ type: 'setTaxLevel', level })
  const research = state.research[country]
  if (research) {
    for (const category of researchCategories(state, rules, country)) {
      if (research.active[category]) continue
      const project = cheapestOpen(state, rules, country, category)
      if (project !== null) moves.push({ type: 'pickResearch', project })
    }
  }
  return moves
}

/**
 * What a country's AI sees as it weighs projects, worked out once a think: whether food or equipment is short,
 * whether equipment is idle, whether it or minerals are in surplus, the minerals a new workshop or guild would get, its people's
 * and its merchants' room for more luxuries, and last month's needs met (the shares a province without a market gets).
 */
export interface EconomyOutlook {
  foodShort: boolean
  equipmentShort: boolean
  /** Above what it keeps before it sells (`stocks.equipment`). */
  equipmentSurplus: boolean
  /** Whether it wants none and no route of its own sold any last month (`sellsNow`): more would only pile up. */
  equipmentIdle: boolean
  /** Above `goodsSurplusYears` of its people's goods needs today plus `goodsFloor`. */
  goodsSurplus: boolean
  mineralsSurplus: boolean
  /** A day's minerals mined in its land. */
  mineralsMined: Fixed
  /**
   * The minerals a day a new workshop would find (it works before the guilds): a day's mined, plus the stock
   * spread over `mineralsYears`, what its routes brought a day last month and one merchant's load more when it could
   * buy it (`oreLoad`), less what its workshops use at a full share. Below 0 when they're short.
   */
  mineralsForWorkshops: Fixed
  /** What a new guild would find: `mineralsForWorkshops` less what its guilds use at a full share. */
  mineralsSpare: Fixed
  /**
   * The luxuries a day it could make more of and still use (≥ 0): the larger of what its people lacked last month and
   * what it could sell (`luxuryMarket`) beyond what it made past their want, less what its guilds being built will
   * make. It could sell no more while over `UNSOLD` a day of what it made past their want lay unsold. Null before a
   * month has closed.
   */
  luxuriesRoom: Fixed | null
  goodsMet: Fixed
  luxuriesMet: Fixed
  /**
   * What the best routes abroad it doesn't have would bring it a month, best first: as many as a building gives
   * merchants. None while a merchant is free: it needs no more of them.
   */
  routeWorths: readonly Fixed[]
}

/** More than any building's merchants, so an outlook weighs its routes once. */
const ROUTES_WEIGHED = 3

/** The luxuries a day past its people's want that may go unsold before a country counts on selling no more. */
const UNSOLD = ONE / 2

/** Whether one of `country`'s provinces is building a workshop or a guild, which would use the next load of ore. */
function buildingForOre(state: GameState, rules: GameRules, country: string): boolean {
  return ownedBy(state, rules, country).some((p) => {
    const building = state.provinces[p.key]!.construction
    if (building?.kind !== 'building') return false
    const { effects } = rules.buildings.find((b) => b.id === building.building)!
    return effects.workshop !== null || effects.guild !== null
  })
}

/**
 * The minerals a day one merchant of `country` would bring at a full relationship: when one is free or on a
 * domestic route, trade can pay for a merchant's worth a month beside its other imports (`importRoom`), a partner
 * that isn't a rival can spare some, and no workshop or guild is on its way. Else 0.
 * Without it, a country with no ore would never build its first workshop.
 */
function oreLoad(state: GameState, rules: GameRules, country: string): Fixed {
  const { total, working } = merchantsOf(state, rules, country)
  const movable =
    working < total || state.trade.routes.some((r) => r.owner === country && r.kind === 'domestic')
  if (!movable || buildingForOre(state, rules, country)) return 0
  const gold = importRoom(state, rules, country) - importsLast(state, country)
  if (gold < rules.trade.merchantGoldPerMonth) return 0
  const seller = partners(state, rules, country).find(
    (p) =>
      spareOf(state, rules, p, 'minerals') > 0 && routeBlock(state, rules, country, p) === null,
  )
  if (seller === undefined) return 0
  const route = newRoute(state, rules, country, {
    partner: seller,
    good: 'minerals',
    direction: 'buy',
  })
  const carried = monthlyCapacity(state, rules, { ...route, relationship: fixed(100) })
  return roundDiv(ratio(carried, rules.trade.values.minerals), 30)
}

/** The luxuries a day that `country`'s guilds being built will make, `spare` minerals a day being left for them. */
function luxuriesComing(
  state: GameState,
  rules: GameRules,
  country: string,
  spare: Fixed,
  outputs?: ReadonlyMap<string, ProvinceOutput>,
): Fixed {
  let coming = 0
  for (const { key } of ownedBy(state, rules, country)) {
    const { construction } = state.provinces[key]!
    if (construction?.kind !== 'building') continue
    const { effects } = rules.buildings.find((b) => b.id === construction.building)!
    if (effects.guild === null && effects.luxuriesPerDay === 0) continue
    const was = outputs?.get(key) ?? provinceOutput(state, rules, key)
    const project = { type: 'build', province: key, building: construction.building } as const
    const now = provinceOutput(built(state, rules, project), rules, key)
    const share = mineralShare(spare, now.guild.minerals - was.guild.minerals)
    coming += now.luxuries - was.luxuries + mul(now.guild.luxuries - was.guild.luxuries, share)
  }
  return coming
}

/**
 * `country`'s outlook at its think. Its minerals are in surplus above `mineralsYears` of what its workshops and
 * guilds use at a full share, summed from `outputs` (its provinces' outputs today, worked out here when not
 * given).
 */
export function economyOutlook(
  state: GameState,
  rules: GameRules,
  country: string,
  outputs?: ReadonlyMap<string, ProvinceOutput>,
): EconomyOutlook {
  const here = state.countries[country]
  const last = here?.lastMonth ?? null
  const met = needsMet(last)
  let mined = 0
  let workshops = 0
  let guilds = 0
  let goodsWanted = 0
  for (const p of ownedBy(state, rules, country)) {
    if (outsideEconomy(state.provinces[p.key]!)) continue
    const out = outputs?.get(p.key) ?? provinceOutput(state, rules, p.key)
    mined += out.minerals
    goodsWanted += out.goodsWanted
    workshops += out.workshop.minerals
    guilds += out.guild.minerals
  }
  const { mineralsYears, goodsSurplusYears, goodsFloor } = rules.ai.economy
  const minerals = here?.stock.minerals ?? 0
  // Net of what it sold, but never a loss: it sells only what it can spare.
  const brought = last && last.days > 0 ? Math.max(0, roundDiv(last.minerals.trade, last.days)) : 0
  const forWorkshops =
    mined +
    (mineralsYears > 0 ? roundDiv(minerals, mineralsYears * 365) : 0) +
    brought +
    (here ? oreLoad(state, rules, country) : 0) -
    workshops
  const crew = merchantsOf(state, rules, country)
  let luxuriesRoom: Fixed | null = null
  if (last && last.days > 0) {
    const got = last.luxuriesMade - last.luxuriesSold + last.luxuriesWorth
    const lacked = Math.max(0, roundDiv(last.luxuriesWanted - got, last.days))
    const over = Math.max(0, roundDiv(last.luxuriesMade - last.luxuriesWanted, last.days))
    const unsold = over - roundDiv(last.luxuriesSold, last.days) > UNSOLD
    const sells = unsold ? 0 : luxuryMarket(state, rules, country) - over
    const coming = luxuriesComing(state, rules, country, forWorkshops - guilds, outputs)
    luxuriesRoom = Math.max(0, Math.max(lacked, sells) - coming)
  }
  return {
    foodShort: shortOfFood(state, rules, country),
    equipmentShort: shortOfEquipment(state, rules, country),
    equipmentSurplus: equipmentInSurplus(state, rules, country),
    equipmentIdle:
      here !== undefined &&
      wantOf(state, rules, country, 'equipment') <= 0 &&
      !sellsNow(state, country, 'equipment'),
    goodsSurplus: (here?.stock.goods ?? 0) > goodsSurplusYears * 365 * goodsWanted + goodsFloor,
    mineralsMined: mined,
    mineralsSurplus: minerals > (workshops + guilds) * mineralsYears * 365,
    mineralsForWorkshops: forWorkshops,
    mineralsSpare: forWorkshops - guilds,
    luxuriesRoom,
    goodsMet: met.goodsRest,
    luxuriesMet: met.luxuriesRest,
    routeWorths:
      crew.working < crew.total ? [] : bestRouteValues(state, rules, country, ROUTES_WEIGHED),
  }
}

/**
 * What a province makes in a day, valued at trade values (food and equipment weighted while short; equipment,
 * goods and minerals worth nothing in surplus, nor equipment while idle), less what its people need at trade values (goods nothing in
 * surplus, when the pile meets them), and with its markets' gold on what they'd consume at market values.
 */
function dayWorth(rules: GameRules, out: ProvinceOutput, outlook: EconomyOutlook): Fixed {
  const v = rules.trade.values
  const { foodShortWeight, equipmentShortWeight } = rules.ai.economy
  const food = mul(out.farming, v.food)
  const equipment = mul(out.workshop.equipment, v.equipment)
  const { goldShare, goodsValue, luxuriesValue } = rules.economy.market
  const market =
    out.market === 0
      ? 0
      : mul(
          out.market,
          mul(
            goldShare,
            mul(mul(out.goodsWanted, goodsValue), outlook.goodsMet) +
              mul(mul(out.luxuriesWanted, luxuriesValue), outlook.luxuriesMet),
          ),
        )
  return (
    out.tax +
    out.corruption +
    (outlook.foodShort ? mul(food, foodShortWeight) : food) +
    (outlook.mineralsSurplus
      ? 0
      : mul(out.minerals - out.workshop.minerals - out.guild.minerals, v.minerals)) +
    mul(out.coal, v.coal) +
    (outlook.goodsSurplus ? 0 : mul(out.goods + out.workshop.goods - out.goodsWanted, v.goods)) +
    (outlook.equipmentShort
      ? mul(equipment, equipmentShortWeight)
      : outlook.equipmentSurplus || outlook.equipmentIdle
        ? 0
        : equipment) +
    mul(out.luxuries + out.guild.luxuries, v.luxuries) -
    mul(out.luxuriesWanted, v.luxuries) +
    market
  )
}

/**
 * `state` with `command`'s project finished. A new building has the staff its province can hire: its jobs, the
 * low-wage ones by the province's slaves not yet working first, fitted to the people free.
 */
function built(state: GameState, rules: GameRules, command: BuildCommand): GameState {
  const here = state.provinces[command.province]!
  let changed: typeof here
  if (command.type === 'build') {
    const slavesFree = here.slaves - here.staff.reduce((sum, s) => sum + s.slaves, 0)
    const staff = fullStaff(rules, command.building, slavesFree)
    changed = fitStaff(rules, addBuilding(here, command.building, staff))
  } else changed = { ...here, infrastructure: here.infrastructure + 1 }
  return { ...state, provinces: { ...state.provinces, [command.province]: changed } }
}

/** The share of `added` minerals a day that `spare` covers, 0..ONE; ONE when nothing is added. */
function mineralShare(spare: Fixed, added: Fixed): Fixed {
  return added <= 0 ? ONE : Math.min(ONE, ratio(Math.max(0, spare), added))
}

/**
 * `now`, a province's output after a project, as the AI counts it against `was`, before: the workshops and
 * guilds the project adds work at the share of minerals they would find, and the luxuries it adds count only up
 * to what its people lack or its merchants could sell (`luxuriesRoom`).
 */
function asCounted(
  was: ProvinceOutput,
  now: ProvinceOutput,
  outlook: EconomyOutlook,
): ProvinceOutput {
  const w = mineralShare(
    outlook.mineralsForWorkshops,
    now.workshop.minerals - was.workshop.minerals,
  )
  const g = mineralShare(outlook.mineralsSpare, now.guild.minerals - was.guild.minerals)
  const part = (before: Fixed, after: Fixed, share: Fixed) => before + mul(after - before, share)
  const workshop = {
    minerals: part(was.workshop.minerals, now.workshop.minerals, w),
    goods: part(was.workshop.goods, now.workshop.goods, w),
    equipment: part(was.workshop.equipment, now.workshop.equipment, w),
  }
  const guild = {
    minerals: part(was.guild.minerals, now.guild.minerals, g),
    luxuries: part(was.guild.luxuries, now.guild.luxuries, g),
  }
  let luxuries = now.luxuries
  const added = luxuries + guild.luxuries - (was.luxuries + was.guild.luxuries)
  if (outlook.luxuriesRoom !== null && added > outlook.luxuriesRoom)
    luxuries -= added - outlook.luxuriesRoom
  return { ...now, workshop, guild, luxuries }
}

/** Whether `key` borders land a rival of `country` owns. */
function onRivalBorder(state: GameState, rules: GameRules, country: string, key: string): boolean {
  return (neighboursOf(rules).get(key) ?? []).some((n) => {
    const owner = state.provinces[n]?.owner ?? null
    return owner !== null && rivalOf(state, rules, country, owner)
  })
}

/**
 * A month's gold equivalent of `command`'s project for `country`: 30 days of its province's output gain at
 * trade values (as `dayWorth` values it, its new workers' tax and needs included, and its new workshops and
 * guilds as `asCounted` counts them), less its upkeep; with an
 * infirmary's growth at `growthYears` of its province's tax, its merchants at the best routes they could open
 * (`routeWorths`), and never less than a new route's gold each for a trade-minded profile (or, with no merchants, one short of equipment or with equipped regiments and no minerals,
 * which could buy it: then also its month's equipment upkeep at `equipmentShortWeight`), and `fortressGoldPerMonth` for a fortress on a rival's border.
 */
export function projectValue(
  state: GameState,
  rules: GameRules,
  country: string,
  command: BuildCommand,
  before?: ProvinceOutput,
  outlook: EconomyOutlook = economyOutlook(state, rules, country),
): Fixed {
  const key = command.province
  const was = before ?? provinceOutput(state, rules, key)
  const after = built(state, rules, command)
  const now = provinceOutput(after, rules, key)
  let value =
    30 * (dayWorth(rules, asCounted(was, now, outlook), outlook) - dayWorth(rules, was, outlook))
  if (command.type !== 'build') return value
  const building = rules.buildings.find((b) => b.id === command.building)!
  const province = rules.provinces.find((p) => p.key === command.province)!
  const effects = effectsIn(state, rules, building, province)
  value -= building.upkeepPerMonth
  if (effects.hiringBonus > 0) {
    // A school: a month of its extra hiring, at the speed it gives against the speed without it.
    const usual = hiringFactor(rules, state.provinces[key]!)
    const faster = hiringFactor(rules, after.provinces[key]!)
    if (faster !== usual) {
      const hired = (factor: Fixed) => {
        const t = {
          ...after,
          provinces: { ...after.provinces, [key]: hiredIn(after, rules, key, factor) },
        }
        return dayWorth(rules, provinceOutput(t, rules, key), outlook)
      }
      value += 30 * (hired(faster) - hired(usual))
    }
  }
  if (effects.growth > 0)
    value += 30 * mul(now.tax + now.corruption, effects.growth * rules.ai.economy.growthYears)
  // Short of equipment, or with equipped regiments and no minerals to make it, it would buy equipment.
  const buysEquipment = () =>
    (outlook.equipmentShort ||
      (outlook.mineralsMined === 0 && equipmentUpkeepOf(state, rules, country) > 0)) &&
    merchantsOf(state, rules, country).total === 0
  if (effects.merchants > 0) {
    const buys = buysEquipment()
    let worth = outlook.routeWorths.slice(0, effects.merchants).reduce((sum, w) => sum + w, 0)
    if (profileOf(state, rules, country).tradeMinded || buys) {
      const { merchantGoldPerMonth, relationship } = rules.trade
      const least = mulWide(
        merchantGoldPerMonth * effects.merchants,
        roundDiv(relationship.start, 100),
      )
      worth = Math.max(worth, least)
    }
    value += worth
    // And the month's equipment upkeep they could buy, weighted as a shortage.
    if (buys) {
      const upkeep = mul(equipmentUpkeepOf(state, rules, country), rules.trade.values.equipment)
      value += mul(upkeep, rules.ai.economy.equipmentShortWeight)
    }
  }
  if (effects.fortress !== null && onRivalBorder(state, rules, country, command.province))
    value += rules.ai.economy.fortressGoldPerMonth
  return value
}

/**
 * The project `country` starts at its think: of every building and infrastructure level it may start in its
 * land, the best payback (value ÷ gold and goods at trade value) above 0, ties by province, then building, then
 * infrastructure. None while what building may spend (`available`) doesn't cover that project's gold: it saves for
 * it. But while its equipment is short, the best-paying workshop making equipment may use any area's savings.
 */
export function buildMove(state: GameState, rules: GameRules, country: string): Command | null {
  if (!state.countries[country]) return null
  const short = shortOfEquipment(state, rules, country)
  const gold = available(state, country, 'building')
  const any = short ? available(state, country, ...AREAS) : gold
  // Too poor for the cheapest project: nothing to weigh.
  const cheapest = Math.min(
    rules.infrastructure.goldPerLevel,
    ...rules.buildings.map((b) => b.cost.gold),
  )
  if (any < cheapest) return null
  // Every province's output today: the outlook's workshops and each project's "before".
  const owned = ownedBy(state, rules, country)
  const outputs = new Map(owned.map((p) => [p.key, provinceOutput(state, rules, p.key)]))
  const outlook = economyOutlook(state, rules, country, outputs)
  let best: { command: BuildCommand; payback: number } | null = null
  // While short, the best workshop making equipment, which any savings may pay for.
  let supply: { command: BuildCommand; payback: number } | null = null
  for (const province of owned) {
    const options: BuildCommand[] = [
      ...rules.buildings.map((b): BuildCommand => ({
        type: 'build',
        province: province.key,
        building: b.id,
      })),
      { type: 'raiseInfrastructure', province: province.key },
    ]
    const before = outputs.get(province.key)!
    for (const command of options) {
      if (commandRefusal(state, rules, country, command) !== null) continue
      const cost = commandCost(state, rules, command)
      const price = cost.gold + mul(cost.goods, rules.trade.values.goods)
      if (price <= 0) continue
      const payback = projectValue(state, rules, country, command, before, outlook) / price
      if (payback <= 0) continue
      if (best === null || payback > best.payback) best = { command, payback }
      if (
        short &&
        makesEquipment(state, rules, command) &&
        (supply === null || payback > supply.payback)
      )
        supply = { command, payback }
    }
  }
  if (best !== null && gold >= commandCost(state, rules, best.command).gold) return best.command
  if (supply !== null && any >= commandCost(state, rules, supply.command).gold)
    return supply.command
  return null
}

/** Whether `command` builds a workshop that makes equipment. */
function makesEquipment(state: GameState, rules: GameRules, command: BuildCommand): boolean {
  if (command.type !== 'build') return false
  const building = rules.buildings.find((b) => b.id === command.building)!
  const province = rules.provinces.find((p) => p.key === command.province)!
  return (effectsIn(state, rules, building, province).workshop?.equipmentPerDay ?? 0) > 0
}

/** What `here`'s advisors cost a month. */
export const wagesOf = (rules: GameRules, here: CountryState): Fixed =>
  Object.values(here.advisors).reduce(
    (sum, a) => sum + (a ? rules.advisors.salaryPerStat * a.stat : 0),
    0,
  )

/**
 * How much more a month `country`'s advisors may cost: `share` of last month's income, with what it paid for imports
 * added back, after every running bill but its army's and their own, less their wages. Below 0 when they cost
 * too much. 0 before a month has closed.
 */
export function wageRoom(state: GameState, rules: GameRules, country: string, share: Fixed): Fixed {
  const here = state.countries[country]
  if (!here?.lastMonth) return 0
  const bills = otherBills(state, country) - here.lastMonth.gold.advisors
  const left = incomeOf(state, country) + importsLast(state, country) + bills
  return mulWide(Math.max(0, left), share) - wagesOf(rules, here)
}

/**
 * The advisor `country` hires at its think: in its profile's order, the first type whose post is empty, its
 * candidate of the highest stat whose salary is below last month's gold change (so its gold keeps rising) and within
 * the `wageRoom` of `advisorHireShare`.
 */
export function advisorMove(state: GameState, rules: GameRules, country: string): Command | null {
  const here = state.countries[country]
  if (!here?.lastMonth) return null
  const rise = ledgerChange(here.lastMonth, 'gold')
  const room = wageRoom(state, rules, country, rules.ai.economy.advisorHireShare)
  for (const type of profileOf(state, rules, country).advisors) {
    if (here.advisors[type]) continue
    let best: { id: string; stat: number } | null = null
    for (const c of here.candidates[type] ?? []) {
      const salary = rules.advisors.salaryPerStat * c.stat
      if (salary >= rise || salary > room) continue
      if (best === null || c.stat > best.stat) best = c
    }
    if (best !== null) return { type: 'hireAdvisor', advisor: best.id }
  }
  return null
}
