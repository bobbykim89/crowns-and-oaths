import type { Text } from '../data/localization'
import { toNumber, type Advisor, type AdvisorType, type GameRules, type GameState } from '../sim'
import { UI_TEXT } from './text-keys'

// The Government panel's advisor posts: each type's hired advisor, or its candidates while the post is empty.

/** One advisor or candidate as a row: name, skill, what they'd add and what they cost. */
export interface AdvisorRowView {
  /** The candidate's or advisor's ID, for the Hire command. */
  id: string
  /** "Aldo Venn" */
  name: string
  /** One star per point of skill: "★★★". */
  stars: string
  /** "Skill 3 of 5", for screen readers. */
  starsLabel: string
  /** "Tax +6%" */
  bonus: string
  /** "3 gold a month" */
  salary: string
}

export interface AdvisorPostView {
  type: string
  /** "Chief of treasury" */
  title: string
  /** The advisor in the post, with Fire; null while it's empty. */
  hired: AdvisorRowView | null
  /** Candidates to Hire; empty while the post is filled. */
  candidates: readonly AdvisorRowView[]
}

/** Every post for `country`, in the rules' order. */
export function advisorsView(
  game: GameState,
  rules: GameRules,
  country: string,
  text: Text,
): AdvisorPostView[] {
  const state = game.countries[country]
  if (!state) throw new Error(`no country "${country}"`)
  const { t } = text
  const maxStat = rules.advisors.statChances.length
  const whole = (n: number) => text.number(n, { decimals: 0 })

  const row = (type: AdvisorType, a: Advisor): AdvisorRowView => ({
    id: a.id,
    name: t(UI_TEXT.advisorName, {
      given: t(`advisorName.given.${a.given}`),
      family: t(`advisorName.family.${a.family}`),
    }),
    stars: t(UI_TEXT.advisorStar).repeat(a.stat),
    starsLabel: t(UI_TEXT.advisorStarsLabel, { stat: a.stat, max: maxStat }),
    bonus: t(`advisor.${type.id}.bonus`, {
      stability: whole(toNumber(type.stabilityPerStat * a.stat)),
      tax: whole(toNumber(type.taxPerStat * a.stat) * 100),
      corruption: whole(toNumber(type.corruptionCutPerStat * a.stat) * 100),
      power: whole(toNumber(type.powerPerStat * a.stat) * 100),
      trade: whole(toNumber(type.tradePerStat * a.stat) * 100),
    }),
    salary: t(UI_TEXT.advisorSalary, {
      value: whole(toNumber(rules.advisors.salaryPerStat * a.stat)),
    }),
  })

  return rules.advisors.types.map((type) => {
    const hired = state.advisors[type.id]
    return {
      type: type.id,
      title: t(`advisor.${type.id}.name`),
      hired: hired ? row(type, hired) : null,
      candidates: hired ? [] : (state.candidates[type.id] ?? []).map((a) => row(type, a)),
    }
  })
}
