import type { Text } from '../data/localization'
import { heritageOf, toNumber, type Fixed, type GameRules, type HeritageEffect } from '../sim'
import { regionNameKey, terrainNameKey, UI_TEXT, unitTagNameKey } from './text-keys'

/** A country's heritage as the Faction panel and the Diplomacy view show it. */
export interface HeritageView {
  name: string
  description: string
  /** One line per effect: "Ships' gold and goods -10%", "Attack +10% for heavy cavalry". */
  effects: string[]
}

/** The line of each heritage stat with a fixed name; a unit tag's and a terrain's are built below. */
const STAT_TEXT: Readonly<Record<string, string>> = {
  'ship.cost': UI_TEXT.heritageShipCost,
  'ship.days': UI_TEXT.heritageShipDays,
  'slaves.conquestGold': UI_TEXT.heritageConquestGold,
  'integration.wait': UI_TEXT.heritageIntegrationWait,
  'integration.months': UI_TEXT.heritageIntegrationMonths,
  'integration.gold': UI_TEXT.heritageIntegrationGold,
  'population.growth': UI_TEXT.heritageGrowth,
  'tax.slaves': UI_TEXT.heritageSlaveTax,
  'army.terrainPenalty': UI_TEXT.heritageTerrainPenalty,
  'army.terrainCost': UI_TEXT.heritageTerrainCost,
}

const TAG_TEXT = {
  attack: UI_TEXT.heritageTagAttack,
  defense: UI_TEXT.heritageTagDefense,
  gold: UI_TEXT.heritageTagGold,
} as const

const TERRAIN_TEXT = {
  attack: UI_TEXT.heritageTerrainAttack,
  defense: UI_TEXT.heritageTerrainDefense,
} as const

/** "+10%", "-10%". */
const signedPercent = (text: Text, f: Fixed) =>
  `${text.number(Math.round(toNumber(f) * 100), { decimals: 0, signed: true })}%`

/** An effect's line, its regions named after it when it has any. */
function effectLine(text: Text, e: HeritageEffect): string {
  const { t } = text
  const line = (): string => {
    if (e.stat === 'slaves.conquestGold') {
      return t(UI_TEXT.heritageConquestGold, {
        amount: text.number(toNumber(e.amount), { decimals: 0 }),
      })
    }
    const amount = signedPercent(text, e.amount)
    const fixed = STAT_TEXT[e.stat]
    if (fixed) return t(fixed, { amount })
    const tagged = /^units\.(.+)\.(attack|defense|gold)$/.exec(e.stat)
    if (tagged) {
      const stat = tagged[2] as keyof typeof TAG_TEXT
      return t(TAG_TEXT[stat], { amount, tag: t(unitTagNameKey(tagged[1]!)) })
    }
    const ground = /^army\.(attack|defense)\.(.+)$/.exec(e.stat)
    if (ground) {
      const stat = ground[1] as keyof typeof TERRAIN_TEXT
      return t(TERRAIN_TEXT[stat], { amount, terrain: t(terrainNameKey(ground[2]!)) })
    }
    // The load checks every stat, so this is never reached in a loaded pack.
    return e.stat
  }
  if (e.regions === null) return line()
  const regions = e.regions.map((r) => t(regionNameKey(r))).join(t(UI_TEXT.listSeparator))
  return t(UI_TEXT.heritageInRegions, { effect: line(), regions })
}

/** `country`'s heritage, its name, description and a line per effect; null for none. */
export function heritageView(rules: GameRules, country: string, text: Text): HeritageView | null {
  const heritage = heritageOf(rules, country)
  if (!heritage) return null
  const { t } = text
  return {
    name: t(`heritage.${heritage.id}.name`),
    description: t(`heritage.${heritage.id}.description`),
    effects: heritage.effects.map((e) => effectLine(text, e)),
  }
}
