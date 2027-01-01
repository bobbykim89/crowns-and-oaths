import type { Text } from '../data/localization'
import {
  baseDaysOf,
  commandCost,
  commandRefusal,
  demolition,
  type DemolishCommand,
  daysToFinish,
  draftableShare,
  draftablePeople,
  isCore,
  integrationCost,
  integrationMonthsDone,
  integrationPaused,
  monthsUntil,
  foodDemand,
  foodUnmetShare,
  ledgerChange,
  luxuriesShare,
  ratio,
  mul,
  placementParams,
  isCapital,
  placementProblem,
  provinceOutput,
  rulerEffects,
  slotsAt,
  toNumber,
  type Fixed,
  type GameRules,
  type GameState,
  type BuildCommand,
  type Command,
  type Ledger,
  type Refusal,
  type StockId,
  outsideEconomy,
  siegeDays,
  slaveShare,
  factionLines,
  provinceFactionLines,
  burnsCoal,
  coalMetShare,
  coalMobility,
  colonyManpowerShare,
  coveringMeter,
  coalProduction,
  coalShort,
  difficultyProduction,
  equipmentMetShare,
  equipmentStrength,
  equipmentUpkeepOf,
  ONE,
  CLASS_IDS,
  classesOf,
  classTaxParts,
  jobsFilled,
  ownedBy,
  type ClassId,
  provinceMood,
  type Mood,
} from '../sim'
import { factionNotes, provinceFactionNotes } from './faction-text'
import { provinceMeters } from './faction-view'
import { roundToTotal } from './round-to-total'
import { modifierNotes, textProvinceName } from './event-view'
import { provinceStabilityView, revoltText, type ProvinceStabilityView } from './stability-view'
import {
  BUILD_DAYS,
  classNameKey,
  CORE_MONTHS,
  CORE_YEARS,
  featureNameKey,
  luxuryNameKey,
  RESOURCE_IDS,
  resourceNameKey,
  terrainNameKey,
  UI_TEXT,
  type ResourceId,
} from './text-keys'
import { provinceResearchNotes, siegeResearchNotes } from './research-view'
import { countryName } from './country-name'

// What the top bar shows, worked out from the game state: plain strings, so the component only draws them.
// Every number comes from the country's monthly record, so a tooltip's lines add up to its title.

export interface TooltipRow {
  label: string
  value: string
}

export interface Breakdown {
  title: string
  rows: TooltipRow[]
  notes: string[]
  /** Notes shown greyed, for what doesn't apply yet. */
  mutedNotes?: string[]
  /** The wiki article the tooltip links to. */
  article: string | null
}

export interface StatView {
  id: ResourceId | 'diplomacy' | 'research' | 'faction'
  /** The whole stat, e.g. "Gold 142 +8.2". */
  text: string
  /** The change inside `text`, colored by `direction`; null when there is none. */
  change: string | null
  direction: 'up' | 'down' | 'none'
  greyed: boolean
  /** Shown amber: something is going to waste (research with no project). */
  warning?: boolean
  breakdown: Breakdown | null
}

const ARTICLES: Record<StockId | 'luxuries', string> = {
  gold: 'gold-and-tax',
  food: 'food',
  minerals: 'minerals-and-goods',
  equipment: 'minerals-and-goods',
  goods: 'minerals-and-goods',
  coal: 'coal',
  luxuries: 'luxuries',
}

/** The top bar's resources for `country`: stocks, last month's change (or this month so far), breakdowns. */
export function topBarView(
  game: GameState,
  rules: GameRules,
  country: string,
  text: Text,
): StatView[] {
  const state = game.countries[country]
  if (!state) throw new Error(`no country "${country}"`)
  const { t } = text
  // Before the first month ends, the record so far stands in for last month.
  const ledger = state.lastMonth ?? state.month
  const period = state.lastMonth ? UI_TEXT.econLastMonth : UI_TEXT.econThisMonth
  const owned = rules.provinces.filter((p) => game.provinces[p.key]?.owner === country)
  const people = owned.reduce((sum, p) => sum + (game.provinces[p.key]?.population ?? 0), 0)
  // The buildings that cost upkeep, across the country's provinces.
  const upkeepBuildings = owned.reduce(
    (sum, p) =>
      sum +
      (game.provinces[p.key]?.buildings ?? []).filter(
        (id) => (rules.buildings.find((b) => b.id === id)?.upkeepPerMonth ?? 0) > 0,
      ).length,
    0,
  )
  const signed = (n: number) => text.number(n, { decimals: 1, signed: true })
  const name = (id: ResourceId) => t(resourceNameKey(id))

  /** Labelled lines, rounded so they add up to the rounded total; lines that are 0 are left out. */
  const rows = (lines: readonly [string, Fixed][]): TooltipRow[] => {
    const kept = lines.filter(([, v]) => v !== 0)
    const rounded = roundToTotal(
      kept.map(([, v]) => toNumber(v)),
      1,
    )
    return kept.map(([label], i) => ({ label, value: signed(rounded[i]!) }))
  }

  const lines = (id: StockId, l: Ledger): [string, Fixed][] => {
    const count = { count: owned.length }
    switch (id) {
      case 'gold':
        return [
          [t(UI_TEXT.econTax, count), l.gold.tax],
          [t(UI_TEXT.econCorruption), l.gold.corruption],
          [t(UI_TEXT.econUpkeep, { count: upkeepBuildings }), l.gold.upkeep],
          [t(UI_TEXT.econConstruction), l.gold.construction],
          // No count: the line is last month's salaries, and today's advisors may differ.
          [t(UI_TEXT.econAdvisors), l.gold.advisors],
          [t(UI_TEXT.econEvents), l.gold.events],
          [t(UI_TEXT.econRoutesOpened), l.gold.routes],
          [t(UI_TEXT.econTrade), l.gold.trade],
          [t(UI_TEXT.econTariffs), l.gold.tariffs],
          [t(UI_TEXT.econRecruiting), l.gold.recruiting],
          [t(UI_TEXT.econMercenaries), l.gold.mercenaries],
          [t(UI_TEXT.econArmies), l.gold.armies],
          [t(UI_TEXT.econCommanders), l.gold.commanders],
          [t(UI_TEXT.econClaims), l.gold.claims],
          [t(UI_TEXT.econReparations), l.gold.reparations],
          [t(UI_TEXT.econRansom), l.gold.ransom],
          [t(UI_TEXT.econNavy), l.gold.navy],
          [t(UI_TEXT.econAdmirals), l.gold.admirals],
          [t(UI_TEXT.econMerchantFleet), l.gold.merchantFleet],
          [t(UI_TEXT.econShipbuilding), l.gold.shipbuilding],
          [t(UI_TEXT.econResearch), l.gold.research],
          [t(UI_TEXT.econRepairs), l.gold.repairs],
          [t(UI_TEXT.econRaids), l.gold.raids],
          [t(UI_TEXT.econPirates), l.gold.pirates],
          [t(UI_TEXT.econColonies), l.gold.colonies],
          [t(UI_TEXT.econIntegration), l.gold.integration],
          [t(UI_TEXT.econNewSlaves), l.gold.newSlaves],
          [t(UI_TEXT.econMarkets), l.gold.markets],
        ]
      case 'food':
        return [
          [t(UI_TEXT.econFarming, count), l.food.farming],
          [t(UI_TEXT.econEaten, { people: text.number(people, { decimals: 0 }) }), l.food.eaten],
          [t(UI_TEXT.econSpoiled), l.food.spoiled],
          [t(UI_TEXT.econEvents), l.food.events],
          [t(UI_TEXT.econTrade), l.food.trade],
          [t(UI_TEXT.econArmies), l.food.armies],
          [t(UI_TEXT.econNavy), l.food.navy],
          [t(UI_TEXT.econRaids), l.food.raids],
          [t(UI_TEXT.econPirates), l.food.pirates],
          [t(UI_TEXT.econColonies), l.food.colonies],
        ]
      case 'minerals':
        return [
          [t(UI_TEXT.econMined), l.minerals.mined],
          [t(UI_TEXT.econWorkshops), l.minerals.workshops],
          [t(UI_TEXT.econGuilds), l.minerals.guilds],
          [t(UI_TEXT.econTrade), l.minerals.trade],
          [t(UI_TEXT.econPirates), l.minerals.pirates],
        ]
      case 'goods':
        return [
          [t(UI_TEXT.econMade), l.goods.made],
          [t(UI_TEXT.econWorkshops), l.goods.workshops],
          [t(UI_TEXT.econNeeds), l.goods.needs],
          [t(UI_TEXT.econConstruction), l.goods.construction],
          [t(UI_TEXT.econTrade), l.goods.trade],
          [t(UI_TEXT.econShipbuilding), l.goods.shipbuilding],
          [t(UI_TEXT.econEvents), l.goods.events],
          [t(UI_TEXT.econPirates), l.goods.pirates],
        ]
      case 'coal':
        return [
          [t(UI_TEXT.econMined), l.coal.mined],
          [t(UI_TEXT.econTrade), l.coal.trade],
          [t(UI_TEXT.econBurned), l.coal.burned],
          [t(UI_TEXT.econPirates), l.coal.pirates],
        ]
      case 'equipment':
        return [
          [t(UI_TEXT.econWorkshops), l.equipment.workshops],
          [t(UI_TEXT.econTrade), l.equipment.trade],
          [t(UI_TEXT.econRecruiting), l.equipment.recruiting],
          [t(UI_TEXT.econRefilling), l.equipment.refilling],
          [t(UI_TEXT.econShipbuilding), l.equipment.shipbuilding],
          [t(UI_TEXT.econRefits), l.equipment.refits],
          [t(UI_TEXT.econRepairs), l.equipment.repairs],
          [t(UI_TEXT.econUpkeepEquipment), l.equipment.upkeep],
          [t(UI_TEXT.econPirates), l.equipment.pirates],
          [t(UI_TEXT.econEvents), l.equipment.events],
        ]
    }
  }

  const notes = (id: StockId): string[] => {
    if (id === 'gold') {
      return [
        t(UI_TEXT.econTaxNote),
        ...modifierNotes(
          game,
          rules,
          country,
          ['tax', 'corruption'],
          [null],
          text,
          textProvinceName(text),
        ),
      ]
    }
    if (id === 'coal') {
      const met = text.number(toNumber(coalMetShare(game, rules, country)) * 100, { decimals: 0 })
      const short = coalShort(game, rules, country)
        ? [
            t(UI_TEXT.econCoalShort, {
              percent: text.number(toNumber(coalProduction(game, rules, country)) * 100, {
                decimals: 0,
                signed: true,
              }),
            }),
          ]
        : []
      const mobility = coalMobility(game, rules, country)
      const moves =
        mobility === 0
          ? []
          : [
              t(UI_TEXT.econCoalMobility, {
                percent: text.number(toNumber(mobility) * 100, { decimals: 0, signed: true }),
              }),
            ]
      return [t(UI_TEXT.econCoalMet, { percent: met }), ...moves, ...short]
    }
    if (id === 'equipment') {
      // Only for a country whose regiments use equipment, now or last month.
      const upkeep = equipmentUpkeepOf(game, rules, country)
      if (upkeep === 0 && !((state.lastMonth?.equipmentWanted ?? 0) > 0)) return []
      const percent = (f: Fixed) => text.number(toNumber(f) * 100, { decimals: 0 })
      const strength = equipmentStrength(game, rules, country)
      return [
        t(UI_TEXT.econEquipmentUpkeep, {
          amount: text.number(toNumber(upkeep), { decimals: 0 }),
        }),
        t(UI_TEXT.econEquipmentMet, { percent: percent(equipmentMetShare(game, country)) }),
        ...(strength < ONE ? [t(UI_TEXT.econEquipmentShort, { percent: percent(strength) })] : []),
      ]
    }
    if (id !== 'food') return []
    const max = foodDemand(game, rules, country) * rules.economy.food.storeDays
    const result = [
      t(UI_TEXT.econHarvest, { harvest: t(`harvest.${state.harvest}.name`) }),
      t(UI_TEXT.econStored, {
        value: text.number(toNumber(state.stock.food), { decimals: 0 }),
        max: text.number(toNumber(max), { decimals: 0 }),
      }),
    ]
    if (ledger.foodUnmet > 0) {
      result.push(
        t(UI_TEXT.econUnmet, {
          share: text.number(toNumber(foodUnmetShare(ledger)) * 100, { decimals: 0 }),
        }),
      )
    }
    result.push(t(UI_TEXT.econShortageLater))
    return result
  }

  const stock = (id: StockId): StatView => {
    const total = toNumber(ledgerChange(ledger, id))
    const change = signed(total)
    const shown = Math.round(total * 10) / 10
    return {
      id,
      text: t(UI_TEXT.resource, {
        name: name(id),
        value: text.number(toNumber(state.stock[id]), { decimals: 0 }),
        change,
      }),
      change,
      direction: shown > 0 ? 'up' : shown < 0 ? 'down' : 'none',
      greyed: false,
      breakdown: {
        title: t(period, { name: name(id), change }),
        rows: rows(lines(id, ledger)),
        notes: notes(id),
        article: ARTICLES[id],
      },
    }
  }

  const luxuries = (): StatView => {
    const { luxuriesMade: made, luxuriesWanted: wanted, luxuriesBought: bought } = ledger
    // Nothing wanted yet (no day has run): only luxuries actually made count as met. Otherwise the share
    // stability and tax use, bought ones counting for what they are worth here.
    const share =
      wanted === 0 ? (made + bought > 0 ? 100 : 0) : toNumber(luxuriesShare(ledger)) * 100
    const value = text.number(share, { decimals: 0 })
    const plain = (f: Fixed) => text.number(toNumber(f), { decimals: 1 })
    // What those bought counted beyond a unit each tells how many of them were rare.
    const { rareWeight } = rules.trade.luxuries
    const rare =
      rareWeight > ONE
        ? Math.min(bought, ratio(ledger.luxuriesWorth - bought, rareWeight - ONE))
        : 0
    const own = ledger.luxuriesOwn
    const weight = text.number(toNumber(rareWeight), { decimals: 1 })
    const lines: [label: string, units: Fixed][] = [
      [t(UI_TEXT.econLuxuriesOwn), own],
      [t(UI_TEXT.econLuxuriesPlain), made - own],
      [t(UI_TEXT.econLuxuriesRare, { weight }), rare],
      [t(UI_TEXT.econLuxuriesOther), bought - rare],
      [t(UI_TEXT.econLuxuriesSold), -ledger.luxuriesSold],
    ]
    // With none at all it still says we make none.
    const shown = lines.filter(([, units], i) => units !== 0 || (made === 0 && i === 1))
    const kinds = ledger.luxuryKinds.map((kind) => t(luxuryNameKey(kind)))
    return {
      id: 'luxuries',
      text: t(UI_TEXT.luxuries, { name: name('luxuries'), value }),
      change: null,
      direction: 'none',
      greyed: false,
      breakdown: {
        title: t(period, { name: name('luxuries'), change: `${value}%` }),
        rows: [
          ...shown.map(([label, units]) => ({ label, value: plain(units) })),
          { label: t(UI_TEXT.econNeeds), value: plain(wanted) },
        ],
        notes:
          kinds.length === 0
            ? []
            : [t(UI_TEXT.econLuxuriesVariety, { kinds: kinds.join(t(UI_TEXT.listSeparator)) })],
        article: ARTICLES.luxuries,
      },
    }
  }

  /** "Bond with Colonies 62: colonies give 62% of their manpower", while a meter scales the colonies'. */
  const coveredManpower = (): string[] => {
    const share = colonyManpowerShare(game, rules, country)
    const m = coveringMeter(rules, country)
    const value = m ? game.factions[country]?.meters[m.id]?.value : undefined
    if (share === null || !m || value === undefined) return []
    const points = toNumber(value)
    return [
      t(UI_TEXT.manpowerCovered, {
        meter: t(`meter.${m.id}.name`),
        value: text.number(points, { decimals: Number.isInteger(points) ? 0 : 1 }),
        percent: text.number(Math.round(toNumber(share) * 100), { decimals: 0 }),
      }),
    ]
  }

  const manpower = (): StatView => {
    const share = draftableShare(rules, state.stability)
    const base = rules.government.manpower.base
    /** A ratio as a percentage, to the share's hundredths, without trailing zeros: "5", "3.5", "5.64". */
    const pct = (f: Fixed, signed = false) => {
      const value = Math.round(toNumber(f) * 10_000) / 100
      const decimals = Number.isInteger(value) ? 0 : Number.isInteger(value * 10) ? 1 : 2
      return text.number(value, { decimals, signed })
    }
    const free = draftablePeople(game, rules, country)
    const nonCore = owned.some((p) => !isCore(game, p.key))
    const pool = text.number(Math.floor(toNumber(state.manpowerPool)), { decimals: 0 })
    const max = text.number(state.manpower, { decimals: 0 })
    const m = ledger.manpower
    const poolRows = (
      [
        [UI_TEXT.manpowerRefill, m.refill],
        [UI_TEXT.manpowerRecruited, m.recruiting],
        [UI_TEXT.manpowerRefilled, m.refilling],
        [UI_TEXT.manpowerCrews, m.crews],
        [UI_TEXT.manpowerSettlers, m.colonies],
        [UI_TEXT.manpowerDisbanded, m.disbanded],
        [UI_TEXT.manpowerCut, m.cut],
      ] as const
    )
      .filter(([, v]) => v !== 0)
      .map(([label, v]) => ({
        label: t(label),
        value: text.number(Math.round(toNumber(v)), { decimals: 0, signed: true }),
      }))
    return {
      id: 'manpower',
      text: t(UI_TEXT.manpower, { name: name('manpower'), pool, max }),
      change: null,
      direction: 'none',
      greyed: false,
      breakdown: {
        title: t(UI_TEXT.manpowerTitle),
        rows: poolRows,
        notes: [
          t(UI_TEXT.manpowerPool, { pool, max }),
          t(UI_TEXT.manpowerShare, {
            share: pct(share),
            people: text.number(free, { decimals: 0 }),
          }),
          t(UI_TEXT.manpowerBase, { share: pct(base) }),
          t(UI_TEXT.manpowerStability, {
            change: pct(share - base, true),
          }),
          t(UI_TEXT.manpowerRevolt),
          ...(nonCore ? [t(UI_TEXT.manpowerNotCore)] : []),
          ...coveredManpower(),
          ...factionNotes(game, rules, country, 'manpower', text),
        ],
        article: 'manpower',
      },
    }
  }

  // Coal shows only to a country that burns it.
  const burns = burnsCoal(game, rules, country)
  return RESOURCE_IDS.filter((id) => id !== 'coal' || burns).map((id): StatView => {
    if (id === 'luxuries') return luxuries()
    if (id === 'manpower') return manpower()
    return stock(id)
  })
}

/** A non-core as its province panel shows it; the controls and progress only for the player's own. */
export interface CoreView {
  /** "Not a core". */
  text: string
  /** What being a non-core costs: "Tax -50%", "No recruiting". */
  penalties: string[]
  /** "Integrate: 75 gold, 18 months" and why it can't start now; null while one runs, or not the player's. */
  integrate: { label: string; refusal: string | null } | null
  /** "Integrating: 7 of 18 months" while one runs, else null. */
  progress: string | null
  /** "Paused: occupied" while a running one makes no progress, else null. */
  paused: string | null
  /** The question asked before cancelling a running one, else null. */
  cancel: { confirm: string } | null
}

/**
 * A building's Demolish: its command, the pop-up's question (where its people go), and why it is refused, if it is
 * (in revolt or occupied).
 */
export interface DemolishView {
  command: DemolishCommand
  confirm: string
  unavailable: string | null
}

/** A province's economy as its panel shows it. */
export interface ProvinceEconomyView {
  /** Its population, and last month's change and why. */
  population: { text: string; breakdown: Breakdown }
  /** Its local stability and revolt risk; null on unowned land. */
  stability: ProvinceStabilityView | null
  /** "In revolt: …" while it is in revolt, else null. */
  revolt: string | null
  /** "Legitimacy 58": the player's regional meters in its region, for the player's own province. */
  meters: string[]
  /** "Not a core", its penalties and the owner's integration while it isn't its owner's core, else null. */
  core: CoreView | null
  /** "Occupied by Aidmir", else null. */
  occupied: string | null
  /** "Siege 12/60" while one runs here, else null. */
  siege: string | null
  /** The research behind a fortress siege's days: "Fortification I: Fortress efficiency +15%". */
  siegeResearch: readonly string[]
  /** e.g. "2 / 5" */
  infrastructure: string
  /**
   * What it makes in a month at today's rate; empty for unowned land, which makes nothing for anyone, and
   * for a province in revolt.
   */
  produces: { id: ResourceId; text: string; breakdown: Breakdown | null }[]
  /** Its people by class, lowest tax first; slaves only where there are some. */
  classes: readonly ClassLine[]
  /** Its people's goods and luxuries met last month, whole percents (its market's first claim counted). */
  needs: { goods: number; luxuries: number }
  /**
   * Its own luxury, "Luxury: Spices", and "Its guild makes 15.0 a day" or "A guild here would make 15 a day"; null
   * for a province with none.
   */
  luxury: { text: string; guild: string } | null
  /**
   * e.g. "Buildings · 3 of 5 slots", then each building's name and its staff: "7,500 / 10,000 jobs", or null
   * for a building with no jobs.
   */
  buildings: {
    slotsText: string
    names: string[]
    staffing: (string | null)[]
    /** Each building's Demolish, in the player's provinces only. */
    demolish: (DemolishView | null)[]
  }
  /** What is being built here, if anything. */
  construction: { name: string; daysLeftText: string; progress: number } | null
  /**
   * The next infrastructure level: its cost (null at the highest level) and why Raise is refused, if it is.
   * Null unless it is the player's province.
   */
  raise: { costText: string | null; refusal: string | null } | null
  /** Every building, in rules order; null unless it is the player's province. */
  build: BuildOption[] | null
}

/** A class in a province: "Serfs: 70,750 (71% of people, 74% of tax)". */
export interface ClassLine {
  id: ClassId
  name: string
  people: string
  /** Its share of the province's people, a whole percent: "71". */
  populationShare: string
  /** Its share of the province's tax, a whole percent: "74". */
  taxShare: string
  /**
   * Its people's mood last month, whole percents adding up to 100: happy only for a class that wants luxuries.
   * Null on unowned land.
   */
  mood: { happy: number; content: number; unhappy: number } | null
}

/** The province's people by class, with their shares of its people and of its tax. */
function classLines(game: GameState, rules: GameRules, key: string, text: Text): ClassLine[] {
  const here = game.provinces[key]!
  const classes = classesOf(rules, here)
  const mood = here.owner === null ? null : provinceMood(game, rules, key)
  const percentOf = (f: Fixed) => Math.round(toNumber(f) * 100)
  const parts = classTaxParts(rules, here)
  const taxTotal = CLASS_IDS.reduce((sum, id) => sum + parts[id], 0)
  const whole = (n: number) => text.number(n, { decimals: 0 })
  const share = (part: number, total: number) => whole(total === 0 ? 0 : (part * 100) / total)
  return CLASS_IDS.filter((id) => id !== 'slaves' || classes.slaves > 0).map((id) => ({
    id,
    name: text.t(classNameKey(id)),
    people: whole(classes[id]),
    populationShare: share(classes[id], here.population),
    taxShare: share(parts[id], taxTotal),
    mood: mood && classMood(mood, rules.economy.classes.needs.luxuries[id] > 0, percentOf),
  }))
}

/** A class's mood: unhappy as the province's, happy only if it wants luxuries, the rest content. */
function classMood(
  mood: Mood,
  wantsLuxuries: boolean,
  percentOf: (f: Fixed) => number,
): { happy: number; content: number; unhappy: number } {
  const unhappy = percentOf(mood.unhappy)
  const happy = wantsLuxuries ? Math.min(100 - unhappy, percentOf(mood.happy)) : 0
  return { happy, content: 100 - happy - unhappy, unhappy }
}

/** The province's goods and luxuries met last month, as its people had them, in whole percents. */
function provinceNeeds(
  game: GameState,
  rules: GameRules,
  key: string,
): { goods: number; luxuries: number } {
  const mood = provinceMood(game, rules, key)
  return {
    goods: Math.round(toNumber(mood.goods) * 100),
    luxuries: Math.round(toNumber(mood.luxuries) * 100),
  }
}

/** One row of the Build list. */
export interface BuildOption {
  building: string
  name: string
  /** "60 gold · 40 goods · 125 days": the time at this province's speed today. */
  costText: string
  /** Why the province can't take it (where it may stand, or one already built), or null. Greys the row. */
  unavailable: string | null
  /** Why Build is greyed now (busy, slots, gold, goods), or null. The button's tooltip. */
  refusal: string | null
}

/** Days in a displayed month: the panel shows a day's output times this. */
const MONTH_DAYS = 30

/** `key`'s own luxury and what a guild makes of it a day; null for a province with none. */
function luxuryView(
  game: GameState,
  rules: GameRules,
  key: string,
  { t, number }: Text,
): ProvinceEconomyView['luxury'] {
  const here = game.provinces[key]!
  const kind = rules.provinces.find((p) => p.key === key)!.luxury
  if (kind === null) return null
  const guilds = rules.buildings.filter((b) => b.effects.luxuriesPerDay > 0).map((b) => b.id)
  const works = here.buildings.some((id) => guilds.includes(id))
  // Occupied or in revolt, it makes nothing for its owner.
  const made = outsideEconomy(here) ? 0 : (provinceOutput(game, rules, key).ownLuxury?.made ?? 0)
  const { guildPerDay } = rules.luxuries
  return {
    text: t(UI_TEXT.provinceLuxury, { name: t(luxuryNameKey(kind)) }),
    guild: works
      ? t(UI_TEXT.provinceLuxuryGuild, { amount: number(toNumber(made), { decimals: 1 }) })
      : t(UI_TEXT.provinceLuxuryNoGuild, {
          amount: number(toNumber(guildPerDay), { decimals: 0 }),
        }),
  }
}

/** Null for sea zones and wasteland. `player` is the country whose provinces show Build and Raise. */
export function provinceEconomyView(
  game: GameState,
  rules: GameRules,
  key: string,
  text: Text,
  player: string,
): ProvinceEconomyView | null {
  const here = game.provinces[key]
  const province = rules.provinces.find((p) => p.key === key)
  if (!here || !province) return null
  const { t } = text
  const whole = (n: number) => text.number(n, { decimals: 0 })
  const signedWhole = (n: number) => text.number(n, { decimals: 0, signed: true })
  const signed = (n: number) => text.number(n, { decimals: 1, signed: true })
  const monthly = (perDay: Fixed) => toNumber(perDay * MONTH_DAYS)
  const name = (id: ResourceId) => t(resourceNameKey(id))

  /** Lines for a month of a daily amount, rounded to add up; lines that are 0 are left out. */
  const rows = (lines: readonly [string, Fixed][]): TooltipRow[] => {
    const kept = lines.filter(([, v]) => v !== 0)
    const rounded = roundToTotal(
      kept.map(([, v]) => monthly(v)),
      1,
    )
    return kept.map(([label], i) => ({ label, value: signed(rounded[i]!) }))
  }
  const perMonth = (id: ResourceId, total: number) =>
    t(UI_TEXT.provincePerMonth, { name: name(id), change: signed(total) })

  // Population: last month's change, line by line.
  const change = here.lastChange
  const population: ProvinceEconomyView['population'] = {
    text:
      here.slaves === 0
        ? whole(here.population)
        : t(UI_TEXT.provincePopulationSlaves, {
            people: whole(here.population),
            slaves: whole(here.slaves),
            share: whole(toNumber(slaveShare(here)) * 100),
          }),
    breakdown:
      change === null
        ? {
            title: t(UI_TEXT.provincePopulation),
            rows: [],
            // Unowned land never changes, so for it no month will ever "end".
            notes: [
              t(
                here.owner === null ? UI_TEXT.provinceUnownedNoChange : UI_TEXT.provinceNoChangeYet,
              ),
            ],
            article: 'population',
          }
        : {
            title: t(UI_TEXT.econLastMonth, {
              name: t(UI_TEXT.provincePopulation),
              change: signedWhole(change.grew - change.movedAway + change.movedIn - change.died),
            }),
            rows: (
              [
                [UI_TEXT.provinceGrew, change.grew],
                [UI_TEXT.provinceMovedAway, -change.movedAway],
                [UI_TEXT.provinceMovedIn, change.movedIn],
                [UI_TEXT.provinceDied, -change.died],
              ] as const
            )
              .filter(([, v]) => v !== 0)
              .map(([label, v]) => ({ label: t(label), value: signedWhole(v) })),
            notes: [],
            article: 'population',
          },
  }

  const produces: ProvinceEconomyView['produces'] = []
  const ownerId = here.owner
  const owner = ownerId === null ? undefined : game.countries[ownerId]
  if (owner && ownerId !== null && !outsideEconomy(here)) {
    const o = provinceOutput(game, rules, key)
    /** The owner's timed modifiers of `kinds` that reach this province: its own and the country's. */
    const modifiers = (kinds: Parameters<typeof modifierNotes>[3]) =>
      modifierNotes(game, rules, ownerId, kinds, [key, null], text, textProvinceName(text))
    /** The owner's research notes for this province's buildings that make any of `kinds`. */
    const research = (kinds: Parameters<typeof provinceResearchNotes>[3]) =>
      provinceResearchNotes(game, rules, key, kinds, text)
    /**
     * A tooltip of what raises this output beyond its buildings (slave labor, the faction meters, research),
     * or none when nothing does. Labor and the meters show only while the output is made.
     */
    // A burner's coal: its production gain, or its shortage's loss.
    const coal = coalProduction(game, rules, ownerId)
    const coalNote =
      coal === 0
        ? []
        : [
            t(coalShort(game, rules, ownerId) ? UI_TEXT.provinceCoalShort : UI_TEXT.provinceCoal, {
              percent: signedWhole(toNumber(coal) * 100),
            }),
          ]
    const difficulty = difficultyProduction(game, rules, ownerId)
    const difficultyNote =
      difficulty === 0
        ? []
        : [t(UI_TEXT.provinceDifficulty, { percent: signedWhole(toNumber(difficulty) * 100) })]
    const outputNotes = (
      id: ResourceId,
      perDay: Fixed,
      kinds: Parameters<typeof provinceResearchNotes>[3],
    ): Breakdown | null => {
      const made = perDay > 0
      const notes = [
        ...(made && o.labor > 0
          ? [t(UI_TEXT.provinceSlaveLabor, { percent: signedWhole(toNumber(o.labor) * 100) })]
          : []),
        ...(made ? factionNotes(game, rules, ownerId, 'production', text) : []),
        ...(made ? provinceFactionNotes(game, rules, key, 'production', text) : []),
        ...(made && id === 'luxuries'
          ? provinceFactionNotes(game, rules, key, 'luxuries', text)
          : []),
        ...(made ? coalNote : []),
        ...(made ? difficultyNote : []),
        ...research(kinds),
      ]
      if (notes.length === 0) return null
      return {
        title: perMonth(id, monthly(perDay)),
        rows: [],
        notes,
        article: ARTICLES[id as StockId],
      }
    }
    const rulerCorruption = (country: string): string[] => {
      const points = rulerEffects(game, rules, country).corruption
      const ruler = game.countries[country]?.dynasty?.ruler
      if (points === 0 || !ruler) return []
      return [
        t(UI_TEXT.provinceRulerCorruption, {
          trait: t(`trait.${ruler.trait}.name`),
          points: text.number(toNumber(points) * 100, { decimals: 0, signed: true }),
        }),
      ]
    }
    // What reaches the treasury: tax less corruption, less what its buildings cost to keep.
    const gold = o.tax + o.corruption - o.upkeep
    produces.push({
      id: 'gold',
      text: signed(monthly(gold)),
      breakdown: {
        title: perMonth('gold', monthly(gold)),
        rows: rows([
          [t(UI_TEXT.provinceTax), o.tax],
          [t(UI_TEXT.econCorruption), o.corruption],
          [t(UI_TEXT.provinceUpkeep), -o.upkeep],
        ]),
        notes: [
          t(UI_TEXT.provinceCorruptionRate, { rate: whole(toNumber(o.corruptionRate) * 100) }),
          ...(o.domesticTax > 0
            ? [t(UI_TEXT.provinceDomesticTrade, { value: whole(toNumber(o.domesticTax) * 100) })]
            : []),
          ...rulerCorruption(ownerId),
          ...(o.taxNonCore !== 0
            ? [
                t(UI_TEXT.provinceNotCoreTax, {
                  percent: signedWhole(toNumber(o.taxNonCore) * 100),
                }),
              ]
            : []),
          ...modifiers(['tax', 'corruption']),
          ...factionNotes(game, rules, ownerId, 'tax', text),
          ...research(['taxBonus', 'corruptionCut']),
        ],
        article: ARTICLES.gold,
      },
    })
    const parts = o.farmingParts
    // The faction meters raising production, named: "Caste rigidity".
    const factionFarm = [
      ...factionLines(game, rules, ownerId, 'production'),
      ...provinceFactionLines(game, rules, key, 'production'),
    ]
      .map((l) => t(`meter.${l.meter}.name`))
      .join(t(UI_TEXT.listSeparator))
    produces.push({
      id: 'food',
      text: `${signed(monthly(o.farming))} ${t(UI_TEXT.provinceEats, {
        value: text.number(monthly(o.eaten), { decimals: 1 }),
      })}`,
      breakdown: {
        title: perMonth('food', monthly(o.farming)),
        rows: rows([
          [t(UI_TEXT.provinceFarmBase), parts.base],
          [t(UI_TEXT.provinceFarmTerrain), parts.terrain],
          [t(UI_TEXT.provinceFarmBuildings), parts.buildings],
          [t(UI_TEXT.provinceFarmHarvest), parts.harvest],
          [t(UI_TEXT.provinceFarmFlat), parts.flat],
          [t(UI_TEXT.provinceFarmStability), parts.stability],
          [t(UI_TEXT.provinceFarmRuler), parts.ruler],
          [t(UI_TEXT.provinceFarmSlaves), parts.slaves],
          [factionFarm, parts.faction],
          [name('coal'), parts.coal],
          [t(UI_TEXT.provinceFarmDifficulty), parts.difficulty],
          [t(UI_TEXT.provinceFarmEvents), parts.events],
        ]),
        notes: [...modifiers(['farming']), ...research(['foodBonus', 'foodPerDay'])],
        article: ARTICLES.food,
      },
    })
    if (province.features.includes('minerals')) {
      produces.push({
        id: 'minerals',
        text: signed(monthly(o.minerals)),
        breakdown: outputNotes('minerals', o.minerals, ['mineralsBonus', 'mineralsPerDay']),
      })
    }
    if (province.features.includes('coal')) {
      produces.push({
        id: 'coal',
        text: signed(monthly(o.coal)),
        breakdown: outputNotes('coal', o.coal, ['coalPerDay']),
      })
    }
    // Workshops run at the country's share of the minerals they need, each by its own recipe.
    const atShare = (perDay: Fixed) => mul(perDay, owner.workshopShare)
    if (o.workshops > 0) {
      produces.push({
        id: 'equipment',
        text: signed(monthly(atShare(o.workshop.equipment))),
        breakdown: outputNotes('equipment', atShare(o.workshop.equipment), ['workshop']),
      })
    }
    const goods = o.goods + atShare(o.workshop.goods)
    produces.push({
      id: 'goods',
      text: signed(monthly(goods)),
      breakdown: outputNotes('goods', goods, ['workshop']),
    })
    // Guilds make their extra at the country's share of the minerals they need.
    const luxuries = o.luxuries + mul(o.guild.luxuries, owner.guildShare)
    if (luxuries > 0) {
      produces.push({
        id: 'luxuries',
        text: signed(monthly(luxuries)),
        breakdown: outputNotes('luxuries', luxuries, ['luxuriesPerDay', 'guild']),
      })
    }
  }

  /** A refusal as the player reads it: its feature or terrain named in their language. */
  const reasonText = (r: Refusal) => {
    const params: Record<string, string> = { ...r.params }
    if (params.feature !== undefined) params.feature = t(featureNameKey(params.feature))
    if (params.terrain !== undefined) params.terrain = t(terrainNameKey(params.terrain))
    return t(r.reason, params)
  }
  const days = (baseDays: number, progress: Fixed = 0) =>
    text.plural(BUILD_DAYS, daysToFinish(game, rules, key, baseDays, progress))
  const costText = (command: BuildCommand) => {
    const cost = commandCost(game, rules, command)
    return t(UI_TEXT.buildCost, {
      gold: whole(toNumber(cost.gold)),
      goods: whole(toNumber(cost.goods)),
      days: days(cost.days),
    })
  }
  const refusalText = (command: Command) => {
    const r = commandRefusal(game, rules, player, command)
    return r === null ? null : reasonText(r)
  }

  const underway = here.construction
  const construction: ProvinceEconomyView['construction'] =
    underway === null
      ? null
      : {
          name:
            underway.kind === 'building'
              ? t(`building.${underway.building}.name`)
              : t(UI_TEXT.provinceInfrastructureProject, { level: here.infrastructure + 1 }),
          daysLeftText: days(baseDaysOf(rules, underway), underway.progress),
          progress: toNumber(underway.progress),
        }

  const mine = here.owner === player
  const capital = isCapital(game, key)
  const raiseCommand: Command = { type: 'raiseInfrastructure', province: key }
  const atMax = here.infrastructure >= rules.infrastructure.maxLevel
  const raise: ProvinceEconomyView['raise'] = mine
    ? {
        costText: atMax
          ? null
          : t(UI_TEXT.raiseCost, {
              level: here.infrastructure + 1,
              cost: costText(raiseCommand),
            }),
        refusal: refusalText(raiseCommand),
      }
    : null

  const build: ProvinceEconomyView['build'] = mine
    ? rules.buildings.map((b) => {
        const command: Command = { type: 'build', province: key, building: b.id }
        const placement = placementProblem(b, province, capital)
        const unavailable =
          placement !== null
            ? reasonText({ reason: placement, params: placementParams(b, province, capital) })
            : !b.stackable && here.buildings.includes(b.id)
              ? t(UI_TEXT.buildAlreadyBuilt)
              : null
        return {
          building: b.id,
          name: t(`building.${b.id}.name`),
          costText: costText(command),
          unavailable,
          refusal: unavailable === null ? refusalText(command) : null,
        }
      })
    : null

  const demolish = here.buildings.map((id, index): DemolishView | null => {
    if (!mine) return null
    const command: DemolishCommand = { type: 'demolish', province: key, index, building: id }
    const { moved, idle } = demolition(game, rules, key, index)
    const count = (n: number) => text.number(n, { decimals: 0 })
    const serfs = idle.lowWage + idle.middle + idle.elites
    const workers = moved.lowWage + moved.middle + moved.elites + moved.slaves
    const clauses = [
      workers > 0 ? t(UI_TEXT.demolishMoved, { count: count(workers) }) : null,
      serfs > 0 ? t(UI_TEXT.demolishSerfs, { count: count(serfs) }) : null,
      idle.slaves > 0 ? t(UI_TEXT.demolishSlavesIdle, { count: count(idle.slaves) }) : null,
    ].filter((c) => c !== null)
    const question = t(UI_TEXT.demolishConfirm, {
      building: t(`building.${id}.name`),
      province: textProvinceName(text)(key),
    })
    return {
      command,
      confirm:
        clauses.length === 0
          ? question
          : t(UI_TEXT.demolishDetails, {
              question,
              clauses: clauses.join(t(UI_TEXT.demolishSeparator)),
            }),
      unavailable: refusalText(command),
    }
  })

  const core = coreView(game, rules, key, player, text)
  const siege = here.siege
  return {
    population,
    stability: provinceStabilityView(game, rules, key, text),
    revolt: revoltText(game, rules, key, text),
    meters: provinceMeters(game, rules, key, player, text),
    luxury: luxuryView(game, rules, key, text),
    core,
    occupied:
      here.occupier === null
        ? null
        : t(UI_TEXT.provinceOccupied, { country: countryName(game, text, here.occupier) }),
    siege:
      siege === null
        ? null
        : t(UI_TEXT.provinceSiege, {
            days: siege.days,
            needed: siegeDays(game, rules, key, siege.country),
          }),
    siegeResearch: siegeResearchNotes(game, rules, key, text),
    construction,
    raise,
    build,
    infrastructure: t(UI_TEXT.provinceInfrastructureLevel, {
      level: here.infrastructure,
      max: rules.infrastructure.maxLevel,
    }),
    produces,
    buildings: {
      slotsText: t(UI_TEXT.provinceSectionBuildings, {
        used: here.buildings.length,
        slots: slotsAt(rules.infrastructure, here.infrastructure),
      }),
      names: here.buildings.map((id) => t(`building.${id}.name`)),
      staffing: here.buildings.map((_, i) => {
        const { filled, jobs } = jobsFilled(rules, here, i)
        return jobs === 0
          ? null
          : t(UI_TEXT.provinceStaffing, {
              filled: text.number(filled, { decimals: 0 }),
              jobs: text.number(jobs, { decimals: 0 }),
            })
      }),
      demolish,
    },
    classes: classLines(game, rules, key, text),
    needs: provinceNeeds(game, rules, key),
  }
}

/** `key`'s non-core view for `player`, or null when it is a core or unowned. */
function coreView(
  game: GameState,
  rules: GameRules,
  key: string,
  player: string,
  text: Text,
): CoreView | null {
  const { t } = text
  const here = game.provinces[key]!
  const conquest = here.conquest
  if (here.owner === null || conquest === null) return null
  const cores = rules.military.war.cores
  const whole = (n: number) => text.number(n, { decimals: 0, signed: true })
  const penalties = [
    t(UI_TEXT.integrationTax, { percent: whole(toNumber(cores.tax) * 100) }),
    t(UI_TEXT.integrationManpower),
    t(UI_TEXT.integrationStability, { change: whole(toNumber(cores.localStability)) }),
    t(UI_TEXT.integrationNoRecruiting),
  ]
  const view: CoreView = {
    text: t(UI_TEXT.integrationNotCore),
    penalties,
    integrate: null,
    progress: null,
    paused: null,
    cancel: null,
  }
  if (here.owner !== player) return view
  // `?? null`: a save from before integration holds no `integration` at all.
  const running = conquest.integration ?? null
  const name = textProvinceName(text)(key)
  if (running !== null) {
    const paused = integrationPaused(game, key)
    return {
      ...view,
      progress: t(UI_TEXT.integrationProgress, {
        done: integrationMonthsDone(rules, running),
        months: running.months,
      }),
      paused:
        paused === null
          ? null
          : t(UI_TEXT.integrationPaused, {
              reason: t(
                paused === 'occupied'
                  ? UI_TEXT.integrationPausedOccupied
                  : UI_TEXT.integrationPausedRevolt,
              ),
            }),
      cancel: {
        confirm: t(UI_TEXT.integrationCancelConfirm, { province: name, gold: running.gold }),
      },
    }
  }
  const cost = integrationCost(game, rules, key)
  const refusal = commandRefusal(game, rules, player, { type: 'integrateProvince', province: key })
  let refusalText: string | null = null
  if (refusal?.reason === 'ui.integration.refusal.tooSoon') {
    const months = Math.max(1, monthsUntil(rules, game.day, conquest.integrateOn))
    const parts: string[] = []
    if (months >= 12) parts.push(text.plural(CORE_YEARS, Math.floor(months / 12), {}))
    if (months % 12 > 0) parts.push(text.plural(CORE_MONTHS, months % 12, {}))
    refusalText = t(refusal.reason, { left: parts.join(t(UI_TEXT.listSeparator)) })
  } else if (refusal !== null) {
    refusalText = t(refusal.reason, refusal.params)
  }
  return {
    ...view,
    integrate: {
      label: t(UI_TEXT.integrationIntegrate, { gold: cost.gold, months: cost.months }),
      refusal: refusalText,
    },
  }
}

/** One of the player's non-cores as the Economy panel lists it. */
/** A class across a country: its people and what it pays a month. */
export interface CountryClassRow {
  id: ClassId
  name: string
  /** "1,200,000" */
  people: string
  /** Its share of each province's tax, a month, summed: "54.3". */
  tax: string
}

/**
 * `country`'s people by class across its provinces, lowest tax first (slaves only where it has some), each
 * with its share of each province's tax, a month: the provinces it collects from, outside revolt and
 * occupation.
 */
export function countryClassesView(
  game: GameState,
  rules: GameRules,
  country: string,
  text: Text,
): CountryClassRow[] {
  const people: Record<ClassId, number> = {
    slaves: 0,
    serfs: 0,
    lowWage: 0,
    middle: 0,
    elites: 0,
    nobles: 0,
  }
  const tax: Record<ClassId, number> = { ...people }
  for (const p of ownedBy(game, rules, country)) {
    const here = game.provinces[p.key]!
    const classes = classesOf(rules, here)
    for (const id of CLASS_IDS) people[id] += classes[id]
    if (outsideEconomy(here)) continue
    const parts = classTaxParts(rules, here)
    const total = CLASS_IDS.reduce((sum, id) => sum + parts[id], 0)
    if (total === 0) continue
    const month = provinceOutput(game, rules, p.key).tax * MONTH_DAYS
    for (const id of CLASS_IDS) tax[id] += (month * parts[id]) / total
  }
  return CLASS_IDS.filter((id) => id !== 'slaves' || people.slaves > 0).map((id) => ({
    id,
    name: text.t(classNameKey(id)),
    people: text.number(people[id], { decimals: 0 }),
    tax: text.number(toNumber(Math.round(tax[id])), { decimals: 1 }),
  }))
}

export interface NonCoreRow {
  key: string
  name: string
  /** Its population: "150,000". */
  people: string
  /** "Integrating: 7 of 18 months", "Can integrate now", or why it can't start: "Can start in 3 years". */
  status: string
}

/** The player's non-cores, most populous first (ties to map order), each with its integration's status. */
export function nonCoresView(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): NonCoreRow[] {
  const { t } = text
  const rows: { row: NonCoreRow; population: number }[] = []
  for (const p of rules.provinces) {
    const here = game.provinces[p.key]
    if (here?.owner !== player || here.conquest === null) continue
    const core = coreView(game, rules, p.key, player, text)!
    const status =
      core.progress !== null
        ? [core.progress, ...(core.paused === null ? [] : [core.paused])].join(
            t(UI_TEXT.listSeparator),
          )
        : (core.integrate?.refusal ?? t(UI_TEXT.economyCanIntegrate))
    rows.push({
      row: {
        key: p.key,
        name: textProvinceName(text)(p.key),
        people: text.number(here.population, { decimals: 0 }),
        status,
      },
      population: here.population,
    })
  }
  return rows.sort((a, b) => b.population - a.population).map((r) => r.row)
}
