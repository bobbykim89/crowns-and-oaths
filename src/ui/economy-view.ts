import type { Text } from '../data/localization'
import {
  foodDemand,
  ledgerChange,
  mul,
  provinceOutput,
  slotsAt,
  toNumber,
  type Fixed,
  type GameRules,
  type GameState,
  type Ledger,
  type StockId,
} from '../sim'
import { roundToTotal } from './round-to-total'
import { RESOURCE_IDS, resourceNameKey, UI_TEXT, type ResourceId } from './text-keys'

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
  /** The wiki article the tooltip links to. */
  article: string | null
}

export interface StatView {
  id: ResourceId
  /** The whole stat, e.g. "Gold 142 +8.2". */
  text: string
  /** The change inside `text`, colored by `direction`; null when there is none. */
  change: string | null
  direction: 'up' | 'down' | 'none'
  greyed: boolean
  breakdown: Breakdown | null
}

const ARTICLES: Record<StockId | 'luxuries', string> = {
  gold: 'gold-and-tax',
  food: 'food',
  minerals: 'minerals-and-goods',
  equipment: 'minerals-and-goods',
  goods: 'minerals-and-goods',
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
  const owned = rules.provinces.filter((p) => p.owner === country)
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
        ]
      case 'food':
        return [
          [t(UI_TEXT.econFarming, count), l.food.farming],
          [t(UI_TEXT.econEaten, { people: text.number(people, { decimals: 0 }) }), l.food.eaten],
          [t(UI_TEXT.econSpoiled), l.food.spoiled],
        ]
      case 'minerals':
        return [
          [t(UI_TEXT.econMined), l.minerals.mined],
          [t(UI_TEXT.econWorkshops), l.minerals.workshops],
        ]
      case 'goods':
        return [
          [t(UI_TEXT.econMade), l.goods.made],
          [t(UI_TEXT.econWorkshops), l.goods.workshops],
          [t(UI_TEXT.econConstruction), l.goods.construction],
        ]
      case 'equipment':
        return [[t(UI_TEXT.econWorkshops), l.equipment.workshops]]
    }
  }

  const notes = (id: StockId): string[] => {
    if (id === 'gold') return [t(UI_TEXT.econTaxNote)]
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
      const demand = -ledger.food.eaten + ledger.foodUnmet
      result.push(
        t(UI_TEXT.econUnmet, {
          share: text.number((ledger.foodUnmet / demand) * 100, { decimals: 0 }),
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
    const { luxuriesMade: made, luxuriesWanted: wanted } = ledger
    // Nothing wanted yet (no day has run): only luxuries actually made count as met.
    const share = wanted === 0 ? (made > 0 ? 100 : 0) : Math.min(100, (made / wanted) * 100)
    const value = text.number(share, { decimals: 0 })
    const plain = (f: Fixed) => text.number(toNumber(f), { decimals: 1 })
    return {
      id: 'luxuries',
      text: t(UI_TEXT.luxuries, { name: name('luxuries'), value }),
      change: null,
      direction: 'none',
      greyed: false,
      breakdown: {
        title: t(period, { name: name('luxuries'), change: `${value}%` }),
        rows: [
          { label: t(UI_TEXT.econLuxuriesMade), value: plain(made) },
          { label: t(UI_TEXT.econLuxuriesWanted), value: plain(wanted) },
        ],
        notes: [],
        article: ARTICLES.luxuries,
      },
    }
  }

  return RESOURCE_IDS.map((id): StatView => {
    if (id === 'luxuries') return luxuries()
    if (id === 'manpower') {
      return {
        id,
        text: t(UI_TEXT.placeholderStat, { name: name(id), value: 0 }),
        change: null,
        direction: 'none',
        greyed: true,
        breakdown: null,
      }
    }
    return stock(id)
  })
}

/** A province's economy as its panel shows it. */
export interface ProvinceEconomyView {
  /** Its population, and last month's change and why. */
  population: { text: string; breakdown: Breakdown }
  /** e.g. "2 / 5" */
  infrastructure: string
  /** What it makes in a month at today's rate; empty for unowned land, which makes nothing for anyone. */
  produces: { id: ResourceId; text: string; breakdown: Breakdown | null }[]
  /** e.g. "Buildings · 3 of 5 slots", then each building's name. */
  buildings: { slotsText: string; names: string[] }
}

/** Days in a displayed month: the panel shows a day's output times this. */
const MONTH_DAYS = 30

/** Null for sea zones and wasteland. */
export function provinceEconomyView(
  game: GameState,
  rules: GameRules,
  key: string,
  text: Text,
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
    text: whole(here.population),
    breakdown:
      change === null
        ? {
            title: t(UI_TEXT.provincePopulation),
            rows: [],
            // Unowned land never changes, so for it no month will ever "end".
            notes: [
              t(
                province.owner === null
                  ? UI_TEXT.provinceUnownedNoChange
                  : UI_TEXT.provinceNoChangeYet,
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
  const owner = province.owner === null ? undefined : game.countries[province.owner]
  if (owner) {
    const o = provinceOutput(game, rules, key)
    const gold = o.tax + o.corruption
    produces.push({
      id: 'gold',
      text: signed(monthly(gold)),
      breakdown: {
        title: perMonth('gold', monthly(gold)),
        rows: rows([
          [t(UI_TEXT.provinceTax), o.tax],
          [t(UI_TEXT.econCorruption), o.corruption],
        ]),
        notes: [
          t(UI_TEXT.provinceCorruptionRate, { rate: whole(toNumber(o.corruptionRate) * 100) }),
        ],
        article: ARTICLES.gold,
      },
    })
    const parts = o.farmingParts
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
        ]),
        notes: [],
        article: ARTICLES.food,
      },
    })
    if (province.features.includes('minerals')) {
      produces.push({ id: 'minerals', text: signed(monthly(o.minerals)), breakdown: null })
    }
    // Workshops run at the country's share of the minerals they need, each by its own recipe.
    const atShare = (perDay: Fixed) => mul(perDay, owner.workshopShare)
    if (o.workshops > 0) {
      produces.push({
        id: 'equipment',
        text: signed(monthly(atShare(o.workshop.equipment))),
        breakdown: null,
      })
    }
    const goods = o.goods + atShare(o.workshop.goods)
    produces.push({ id: 'goods', text: signed(monthly(goods)), breakdown: null })
    if (o.luxuries > 0) {
      produces.push({ id: 'luxuries', text: signed(monthly(o.luxuries)), breakdown: null })
    }
  }

  return {
    population,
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
    },
  }
}
