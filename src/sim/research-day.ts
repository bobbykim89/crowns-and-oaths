import { mul } from './fixed'
import type { GameRules, GameState } from './game'
import { charge } from './navy'
import { bonusesOf, researchPoints } from './research'
import { projectState, withCountryResearch } from './research-commands'
import { RESEARCH_CATEGORIES } from './research-rules'
import { notify } from './succession'

/**
 * The player's research for the day: the day's points (the boost paid in gold, or switched off when the
 * treasury can't cover it), split evenly over the active projects in category order (the remainder and any share beyond a
 * project's need go to the pool, as does everything with nothing active), then every active project at its
 * cost finishes, and its category moves on to the next level of its line when that is open. Other countries
 * don't research until the AI.
 */
export function researchDay(state: GameState, rules: GameRules): GameState {
  const player = state.player
  if (player === null || !state.research[player] || !state.countries[player]) return state
  let s = state
  const points = researchPoints(s, rules, player)
  let total = points.total
  if (s.research[player]!.boost) {
    // The boost pays only when the treasury covers the whole day; otherwise it switches off.
    const cost = mul(points.boost, rules.research.goldPerBoostedPoint)
    if (s.countries[player]!.stock.gold >= cost) {
      s = charge(s, player, 'gold', 'research', cost)
    } else {
      total -= points.boost
      s = withCountryResearch(s, player, (here) => ({ ...here, boost: false }))
      s = notify(s, { notice: 'researchBoostOff', country: player })
    }
  }

  s = withCountryResearch(s, player, (here) => {
    const active = RESEARCH_CATEGORIES.flatMap((c) => (here.active[c] ? [here.active[c]] : []))
    if (active.length === 0) return { ...here, pool: here.pool + total }
    const share = Math.floor(total / active.length)
    let pool = here.pool + total - share * active.length
    const progress = { ...here.progress }
    for (const id of active) {
      const cost = rules.research.projects.find((p) => p.id === id)!.cost
      const done = progress[id] ?? 0
      const put = Math.max(0, Math.min(share, cost - done))
      progress[id] = done + put
      pool += share - put
    }
    return { ...here, progress, pool }
  })

  for (const category of RESEARCH_CATEGORIES) {
    const here = s.research[player]!
    const id = here.active[category]
    if (!id) continue
    const project = rules.research.projects.find((p) => p.id === id)!
    if ((here.progress[id] ?? 0) < project.cost) continue
    const finished = [...here.finished, id]
    const progress = { ...here.progress }
    delete progress[id]
    const active = { ...here.active }
    delete active[category]
    s = withCountryResearch(s, player, () => ({
      ...here,
      finished,
      progress,
      active,
      ...bonusesOf(rules, finished),
    }))
    const next = rules.research.projects.find(
      (p) => p.line !== null && p.line === project.line && p.level === project.level + 1,
    )
    const nextId = next && projectState(s, rules, player, next.id) === 'open' ? next.id : null
    if (nextId !== null) {
      // The next level takes the pool at once, up to what it still needs, as a pick does.
      const cost = next!.cost
      s = withCountryResearch(s, player, (r) => {
        const had = r.progress[nextId] ?? 0
        const taken = Math.min(r.pool, cost - had)
        return {
          ...r,
          active: { ...r.active, [category]: nextId },
          progress: { ...r.progress, [nextId]: had + taken },
          pool: r.pool - taken,
        }
      })
    }
    s = notify(s, { notice: 'researchFinished', country: player, project: id, next: nextId })
  }
  return s
}
