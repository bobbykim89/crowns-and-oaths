import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { monthsToDays, newGame, type GameState, type OpenTask } from '../sim'
import type { ColonySite } from '../sim/colonization'
import { ongoingView } from './ongoing-view'

const { rules, text } = await loadBaseContent()

const withTasks = (g: GameState, country: string, tasks: OpenTask[]): GameState => ({
  ...g,
  countries: { ...g.countries, [country]: { ...g.countries[country]!, tasks } },
})
const withSites = (g: GameState, sites: Record<string, ColonySite>): GameState => ({
  ...g,
  colonization: { ...g.colonization, ...sites },
})
const site = (country: string, stage: ColonySite['stage'], until: number | null): ColonySite => ({
  country,
  stage,
  until,
  response: stage === 'exploring' ? null : 'welcome',
})

test('a dominance task shows its name, what it needs and its months left', () => {
  const g = newGame(rules, 1, 'seirone')
  const until = g.day + monthsToDays(rules, 7)
  const rows = ongoingView(
    withTasks(g, 'seirone', [{ task: 'sarga_pirates', until }]),
    rules,
    'seirone',
    text,
  )
  expect(rows).toEqual([
    {
      id: expect.any(String),
      title: "Patrol Sarga's shores",
      need: 'To do: naval dominance 75% in a sea zone off Sarga',
      leftText: '7 months left',
    },
  ])
})

test('an army task and a waiting task say what they need or what comes at their end', () => {
  const g = newGame(rules, 1, 'seirone')
  const until = g.day + monthsToDays(rules, 3)
  const rows = ongoingView(
    withTasks(g, 'seirone', [
      { task: 'serf_rebellion', until },
      { task: 'dagoria_repays', until },
    ]),
    rules,
    'seirone',
    text,
  )
  expect(rows.map((r) => r.title)).toEqual([
    'Put down the serf rebellion',
    "Dagoria repays the winter's help",
  ])
  expect(rows[0]!.need).toBe(`To do: an army in ${text.t('country.white_mountain.name')}'s land`)
  expect(rows[1]!.need).toMatch(/^At its end: .*gold/i)
  expect(rows[1]!.leftText).toBe('3 months left')
})

test('an infrastructure task names its province and level and needs nothing more', () => {
  const g = newGame(rules, 1, 'leon')
  const until = g.day + monthsToDays(rules, 11)
  const rows = ongoingView(
    withTasks(g, 'leon', [
      { task: 'colony_request', until, province: 'costa_serena', level: 1 },
      { task: 'colony_request', until, province: 'costa_serena' },
    ]),
    rules,
    'leon',
    text,
  )
  expect(rows).toEqual([
    {
      id: expect.any(String),
      title: 'Build up the colony in Costa Serena to infrastructure 2',
      need: null,
      leftText: '11 months left',
    },
    {
      id: expect.any(String),
      title: 'Build up the colony in Costa Serena',
      need: null,
      leftText: '11 months left',
    },
  ])
  expect(rows[0]!.id).not.toBe(rows[1]!.id)
})

test('exploring and settling sites show with their months left, one day left showing 1 month', () => {
  const g = newGame(rules, 1, 'leon')
  const rows = ongoingView(
    withSites(g, {
      costa_serena: site('leon', 'exploring', g.day + 1),
      yarunai: site('leon', 'settling', g.day + monthsToDays(rules, 6)),
    }),
    rules,
    'leon',
    text,
  )
  const name = (key: string) => text.t(`province.${key}.name`)
  expect(rows.map(({ title, need, leftText }) => ({ title, need, leftText }))).toEqual([
    { title: `Exploring ${name('costa_serena')}`, need: null, leftText: '1 month left' },
    { title: `Settling ${name('yarunai')}`, need: null, leftText: '6 months left' },
  ])
})

test('rows run soonest done first, and a task met or a site finished is gone', () => {
  const g = newGame(rules, 1, 'leon')
  const late = g.day + monthsToDays(rules, 9)
  const soon = g.day + monthsToDays(rules, 2)
  const s = withSites(withTasks(g, 'leon', [{ task: 'expedition', until: late }]), {
    costa_serena: site('leon', 'settling', soon),
  })
  expect(ongoingView(s, rules, 'leon', text).map((r) => r.leftText)).toEqual([
    '2 months left',
    '9 months left',
  ])
  // The task met (gone from the list) and the site settled (gone from the sites).
  const done = { ...withTasks(s, 'leon', []), colonization: {} }
  expect(ongoingView(done, rules, 'leon', text)).toEqual([])
})

test("another country's tasks and sites, and a site only explored, are not listed", () => {
  const g = newGame(rules, 1, 'leon')
  const until = g.day + monthsToDays(rules, 4)
  const s = withSites(withTasks(g, 'seirone', [{ task: 'sarga_pirates', until }]), {
    costa_serena: site('seirone', 'settling', until),
    yarunai: site('leon', 'explored', null),
  })
  expect(ongoingView(s, rules, 'leon', text)).toEqual([])
})
