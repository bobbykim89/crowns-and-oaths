import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { newGame, type Advisor, type GameState } from '../sim'
import { normal, testRules, withAdvisor } from '../sim/test-rules'
import { advisorsView } from './advisors-view'

const { text, rules: base } = await loadBaseContent()
const rules = testRules()

/** North's candidates replaced: one per type, each stat 3, named Aldo Venn. */
function withCandidates(s: GameState): GameState {
  const one = (type: string): Advisor[] => [
    { id: `${type}-1-1`, type, given: 'aldo', family: 'venn', stat: 3 },
  ]
  const north = s.countries.north!
  return {
    ...s,
    countries: {
      ...s.countries,
      north: {
        ...north,
        candidates: {
          interior: one('interior'),
          treasury: one('treasury'),
          justice: one('justice'),
        },
      },
    },
  }
}

const g = () => normal(newGame(rules, 1))

test('each post lists its candidates until one is hired', () => {
  const posts = advisorsView(withCandidates(g()), rules, 'north', text)
  expect(posts.map((p) => [p.type, p.title])).toEqual([
    ['interior', 'Chief of interior'],
    ['treasury', 'Chief of treasury'],
    ['justice', 'Chief of justice'],
  ])
  const [interior, treasury, justice] = posts
  expect(interior!.hired).toBeNull()
  expect(interior!.candidates).toEqual([
    {
      id: 'interior-1-1',
      name: 'Aldo Venn',
      stars: '★★★',
      starsLabel: 'Skill 3 of 5',
      bonus: 'Stability target +6',
      salary: '3 gold a month',
    },
  ])
  expect(treasury!.candidates[0]!.bonus).toBe('Tax +6%')
  expect(justice!.candidates[0]!.bonus).toBe('Corruption -12%')
  expect(advisorsView(g(), rules, 'north', text)[0]!.candidates).toHaveLength(3)
})

test('a hired advisor shows instead of the candidates', () => {
  const post = advisorsView(withAdvisor(g(), 'north', 'treasury', 4), rules, 'north', text)[1]!
  expect(post.hired).toMatchObject({ name: 'Aldo Venn', stars: '★★★★', bonus: 'Tax +8%' })
  expect(post.candidates).toEqual([])
})

test("the chief of exterior's bonus is diplomatic power", () => {
  const s = withAdvisor(newGame(base, 1, 'seirone'), 'seirone', 'exterior', 2)
  const exterior = advisorsView(s, base, 'seirone', text).find((p) => p.type === 'exterior')!
  expect(exterior.title).toBe('Chief of exterior')
  expect(exterior.hired!.bonus).toBe('Diplomatic power +8%')
})

test("the chief of commerce's bonus is trade income", () => {
  const s = withAdvisor(newGame(base, 1, 'seirone'), 'seirone', 'commerce', 2)
  const commerce = advisorsView(s, base, 'seirone', text).find((p) => p.type === 'commerce')!
  expect(commerce.title).toBe('Chief of commerce')
  expect(commerce.hired!.bonus).toBe('Trade income +8%')
})
