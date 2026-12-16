import { mul } from './fixed'
import type { GameRules, GameState } from './game'
import { charge } from './navy'
import { bonusesOf, researchPoints } from './research'
import { projectState, withCountryResearch } from './research-commands'
import { RESEARCH_CATEGORIES } from './research-rules'
import { ownedBy } from './ownership'
import { notify } from './succession'

/** The day's research for every country that holds land: each as `countryResearchDay`. */
export function researchDay(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const country of rules.countries) {
    if (!s.research[country] || !s.countries[country]) continue
    if (ownedBy(s, rules, country).length === 0) continue
    s = countryResearchDay(s, rules, country)
  }
  return s
}

/**
 * One country's research for the day: the day's points (the boost paid in gold, or switched off when the
 * treasury can't cover it), split evenly over the active projects in category order (the remainder and any
 * share beyond a project's need go to the pool, as does everything with nothing active), then every active
 * project at its cost finishes, and its category moves on to the next level of its line when that is open.
 * Only the player hears of it: `notify` always tells the player, whoever the notice names.
 */
function countryResearchDay(state: GameState, rules: GameRules, country: string): GameState {
  const told = country === state.player
  let s = state
  const points = researchPoints(s, rules, country)
  let total = points.total
  if (s.research[country]!.boost) {
    // The boost pays only when the treasury covers the whole day; otherwise it switches off.
    const cost = mul(points.boost, rules.research.goldPerBoostedPoint)
    if (s.countries[country]!.stock.gold >= cost) {
      s = charge(s, country, 'gold', 'research', cost)
    } else {
      total -= points.boost
      s = withCountryResearch(s, country, (here) => ({ ...here, boost: false }))
      if (told) s = notify(s, { notice: 'researchBoostOff', country })
    }
  }

  s = withCountryResearch(s, country, (here) => {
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
    const here = s.research[country]!
    const id = here.active[category]
    if (!id) continue
    const project = rules.research.projects.find((p) => p.id === id)!
    if ((here.progress[id] ?? 0) < project.cost) continue
    const finished = [...here.finished, id]
    const progress = { ...here.progress }
    delete progress[id]
    const active = { ...here.active }
    delete active[category]
    s = withCountryResearch(s, country, () => ({
      ...here,
      finished,
      progress,
      active,
      ...bonusesOf(rules, finished),
    }))
    const next = rules.research.projects.find(
      (p) => p.line !== null && p.line === project.line && p.level === project.level + 1,
    )
    const nextId = next && projectState(s, rules, country, next.id) === 'open' ? next.id : null
    if (nextId !== null) {
      // The next level takes the pool at once, up to what it still needs, as a pick does.
      const cost = next!.cost
      s = withCountryResearch(s, country, (r) => {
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
    if (told)
      s = notify(s, { notice: 'researchFinished', country: country, project: id, next: nextId })
  }
  return s
}
