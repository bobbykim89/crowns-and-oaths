import type { Text } from '../data/localization'
import {
  whoMatches,
  decisionProblems,
  effectGold,
  NO_TARGETS,
  toNumber,
  upfrontCost,
  type GameRules,
  type GameState,
} from '../sim'
import { effectLines, refusalText, textProvinceName } from './event-view'
import { DECISION_COOLDOWN, UI_TEXT } from './text-keys'

// The Decisions panel: every decision the country could ever take, greyed with its reasons when it can't now.

export interface DecisionRowView {
  id: string
  name: string
  text: string
  /** Its cost, then each effect: "Cost 78 gold", "Stability target +10 for 12 months". */
  lines: readonly string[]
  /** The first reason it can't be taken now, or null. */
  disabled: string | null
  /** Every reason it can't be taken now, in order. */
  reasons: readonly string[]
}

export function decisionsView(
  game: GameState,
  rules: GameRules,
  country: string,
  text: Text,
): DecisionRowView[] {
  const { t } = text
  return rules.decisions
    .filter((d) => whoMatches(rules, d.who, country))
    .map((d) => {
      const cost = upfrontCost(game, rules, country, NO_TARGETS, d.effects)
      // The gold it takes is its cost, shown once, first.
      const rest = d.effects.filter(
        (e) => !(e.kind === 'gold' && effectGold(game, rules, country, NO_TARGETS, e) < 0),
      )
      const lines = [
        ...(cost.gold > 0
          ? [t(UI_TEXT.decisionCost, { gold: text.number(toNumber(cost.gold), { decimals: 0 }) })]
          : []),
        ...effectLines(game, rules, country, NO_TARGETS, rest, text, textProvinceName(text)).map(
          (l) => l.text,
        ),
      ]
      const reasons = decisionProblems(game, rules, country, d).map((r) =>
        r.reason === DECISION_COOLDOWN
          ? text.plural(DECISION_COOLDOWN, Number(r.params.months))
          : refusalText(text, r),
      )
      return {
        id: d.id,
        name: t(`decision.${d.id}.name`),
        text: t(`decision.${d.id}.text`),
        lines,
        disabled: reasons[0] ?? null,
        reasons,
      }
    })
}
