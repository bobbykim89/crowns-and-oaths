import type { Text } from '../data/localization'
import {
  foodDemand,
  ledgerChange,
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
    const share = wanted === 0 ? 100 : Math.min(100, (made / wanted) * 100)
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
