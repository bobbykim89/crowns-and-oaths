import { baseProfileOf, stageOf, type StageCondition } from './ai-rules'
import { conditionHolds } from './event-effects'
import { ONE } from './fixed'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import { ownedBy } from './ownership'
import { headline } from './succession'
import { inAnyWar, oldClaim } from './war'
import { withNews } from './world-log'

// The AI's stages: at each monthly think, every exit of a country's stage counts the thinks running its
// conditions have held, and the first to reach its months moves the country on (logged as news).

/** Whether `c` holds for `country` now. */
export function stageConditionHolds(
  state: GameState,
  rules: GameRules,
  country: string,
  c: StageCondition,
): boolean {
  switch (c.kind) {
    case 'of':
      if (
        state.countries[c.country] === undefined ||
        ownedBy(state, rules, c.country).length === 0
      ) {
        return c.ifGone ?? false
      }
      return c.conditions.every((inner) => conditionHolds(state, rules, c.country, null, inner))
    case 'builtPerProvince': {
      const land = ownedBy(state, rules, country).map((p) => state.provinces[p.key]!)
      const built = land.reduce((sum, p) => sum + p.buildings.length + p.infrastructure, 0)
      return land.length > 0 && built * ONE >= land.length * c.atLeast
    }
    case 'lostWar': {
      const since = state.day - monthsToDays(rules, c.months)
      return state.log.some((e) => {
        if (e.kind !== 'peace' || e.day < since || e.winner === null) return false
        const { attackers, defenders } = e.sides
        const mine = attackers.includes(country)
          ? attackers
          : defenders.includes(country)
            ? defenders
            : null
        return mine !== null && !mine.includes(e.winner)
      })
    }
    case 'federationAtWar':
      return state.diplomacy.federation.some((m) => inAnyWar(state, m)) === c.is
    case 'ownsHomeRegion': {
      const capital = rules.start.capitals[country]
      const region = rules.provinces.find((p) => p.key === capital)?.region
      if (region === undefined) return false
      return rules.provinces.every(
        (p) => p.region !== region || state.provinces[p.key]?.owner === country,
      )
    }
    default:
      return conditionHolds(state, rules, country, null, c)
  }
}

/**
 * `country`'s stage step at its think: each exit of its stage held one more month (all its conditions hold) or
 * back to 0; the first to reach its months moves it to that stage, its counts reset, and the change logged. A
 * profile without stages takes none.
 */
export function stageStep(state: GameState, rules: GameRules, country: string): GameState {
  const stage = stageOf(state, rules, country)
  const here = state.factions[country]
  if (stage === null || here === undefined) return state
  const before = here.stage?.id === stage.id ? here.stage.held : []
  const held = stage.next.map((exit, i) =>
    exit.when.every((c) => stageConditionHolds(state, rules, country, c))
      ? (before[i] ?? 0) + 1
      : 0,
  )
  const out = stage.next.findIndex((exit, i) => held[i]! >= exit.months)
  if (out < 0) {
    return {
      ...state,
      factions: { ...state.factions, [country]: { ...here, stage: { id: stage.id, held } } },
    }
  }
  const to = stage.next[out]!.to
  const moved = {
    ...state,
    factions: { ...state.factions, [country]: { ...here, stage: { id: to, held: [] } } },
  }
  const profile = baseProfileOf(rules, country).id
  const entry = { kind: 'stageChanged', country, profile, from: stage.id, to } as const
  const player = state.player
  // The new stage's claims may cover the player's land: the player hears of a claim it didn't hold before.
  const claimsUs =
    player !== null &&
    player !== country &&
    !oldClaim(state, rules, country, player) &&
    oldClaim(moved, rules, country, player)
  const told = claimsUs ? headline(moved, { kind: 'claimOnUs', country }) : moved
  return withNews(told, rules, entry, [country])
}
