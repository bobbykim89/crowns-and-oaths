import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { applyCommand, newGame, percent, type Command, type GameState } from '../sim'
import { setStock, withFinishedResearch } from '../sim/test-rules'
import { fullyStaffed } from '../sim/economy-state'
import { researchNotes, researchPanelView, researchStat } from './research-view'

// The base game as Seirone: a royal palace (2 research a day), no university, a wise ruler with no research
// effect, and the Revision of Succession Law finished.
const { rules, text } = await loadBaseContent()
const player = 'seirone'
const start = () => newGame(rules, 1, player)

function act(state: GameState, command: Command): GameState {
  const result = applyCommand(state, rules, player, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const tab = (g: GameState, category: string) =>
  researchPanelView(g, rules, player, text).tabs.find((t) => t.category === category)!

test("the Production tab lists its lines in data order, Crop Rotation's levels open then locked", () => {
  const production = tab(start(), 'production')
  expect(production.greyed).toBeNull()
  expect(production.lines.map((l) => l.name)).toEqual([
    'Crop Rotation',
    'Deep Mining',
    'Workshop Methods',
    'Master Artisans',
    'Fishing Fleets',
    'Shipwright Guilds',
    'Irrigation Works',
  ])
  const crop = production.lines[0]!
  expect(crop.cells.map((c) => [c.label, c.state])).toEqual([
    ['I', 'open'],
    ['II', 'locked'],
    ['III', 'locked'],
  ])
  expect(crop.cells[0]!.command).toEqual({ type: 'pickResearch', project: 'crop_rotation_1' })
  expect(crop.cells[1]!.command).toBeNull()
  expect(crop.cells[1]!.tooltip).toEqual([
    'Crop Rotation II',
    'Costs 9,000 research',
    'Farm efficiency +10%',
    'Needs Crop Rotation I',
  ])
  expect(crop.needs).toBeNull()
  // A single project is its own line, its cell unlabelled.
  const irrigation = production.lines[6]!
  expect(irrigation.cells.map((c) => [c.label, c.state])).toEqual([['', 'locked']])
  expect(irrigation.needs).toBe('needs Crop Rotation III')
})

test('the Government tab shows the Revision of Succession Law done', () => {
  const government = tab(start(), 'government')
  const law = government.lines.find((l) => l.name === 'Revision of Succession Law')!
  expect(law.cells.map((c) => c.state)).toEqual(['done'])
  expect(law.needs).toBeNull()
})

test("every tab is open; Harbor Expansion's levels give +5%, +5% and +10%", () => {
  const view = researchPanelView(start(), rules, player, text)
  expect(view.tabs.map((t) => t.greyed)).toEqual([null, null, null, null])
  const commerce = tab(start(), 'commerce')
  expect(commerce.lines.map((l) => l.name)).toEqual([
    'Merchant Charters',
    'Trade Contracts',
    'Harbor Expansion',
    'Customs Houses',
  ])
  const and = text.t('ui.list.separator')
  expect(commerce.lines[2]!.cells.map((c) => c.tooltip[2])).toEqual(
    [5, 5, 10].map((n) => `Sea route tariffs +${n}%${and}Sea route growth +${n}%`),
  )
  expect(commerce.lines[3]!.needs).toBe('needs Merchant Charters III')
  // A category a mod leaves empty reads so.
  const empty = {
    ...rules,
    research: {
      ...rules.research,
      projects: rules.research.projects.filter((p) => p.category !== 'commerce'),
    },
  }
  expect(
    researchPanelView(newGame(empty, 1, player), empty, player, text).tabs.find(
      (t) => t.category === 'commerce',
    )!.greyed,
  ).toBe('No projects in this category')
})

test('the Military tab is open, its lines in data order, Formations waiting on Drill', () => {
  const military = tab(start(), 'military')
  expect(military.greyed).toBeNull()
  expect(military.lines.map((l) => l.name)).toEqual([
    'Drill',
    'Formations',
    'Training Grounds',
    'Fortification',
    'Naval Docks',
    'Naval Gunnery',
    'Logistics',
    'Gunpowder Weapons',
    'Galleons',
    'Battle Engine Siege Rig',
  ])
  const galleons = military.lines.find((l) => l.name === 'Galleons')!
  expect(galleons.cells[0]!.tooltip).toContain('Build Galleons')
  expect(galleons.needs).toBe('needs Gunpowder Weapons')
  const formations = military.lines[1]!
  expect(formations.cells[0]!.state).toBe('locked')
  expect(formations.needs).toBe('needs Drill I')
  expect(military.lines[0]!.cells[0]!.tooltip).toContain('Army attack +5%')
})

test("an active project's line reads its progress, percent and days left", () => {
  const g = act(start(), { type: 'pickResearch', project: 'crop_rotation_1' })
  const production = tab(g, 'production')
  // 2 a day into one active project: 6,000 takes 3,000 days.
  expect(production.active).toEqual({
    name: 'Crop Rotation I',
    progress: '0 / 6,000',
    percent: 0,
    days: '3,000 days',
    stop: { type: 'stopResearch', category: 'production' },
  })
  expect(production.lines[0]!.cells[0]!.state).toBe('active')
  expect(production.lines[0]!.cells[0]!.percent).toBe(0)
  expect(tab(g, 'government').active).toBeNull()
})

test('days left read "—" with no research a day', () => {
  let g = act(start(), { type: 'pickResearch', project: 'crop_rotation_1' })
  g = { ...g, provinces: { ...g.provinces, seirone: { ...g.provinces.seirone!, buildings: [] } } }
  expect(tab(g, 'production').active!.days).toBe('—')
})

test('the boost line says what it adds and costs; the switch is a command', () => {
  const view = researchPanelView(start(), rules, player, text)
  expect(view.boost).toEqual({
    on: false,
    text: '+1 a day for 0.1 gold a day',
    command: { type: 'setResearchBoost', on: true },
    refusal: null,
  })
  expect(view.pool).toBe('Pool: 0')
  expect(view.perDay.text).toBe('2 a day')
  const broke = setStock(start(), player, 'gold', 0)
  expect(researchPanelView(broke, rules, player, text).boost.refusal).toBe('The treasury is empty')
})

test("the top bar's research reads its day and its sources, amber while no project is active", () => {
  const stat = researchStat(start(), rules, player, text)
  expect(stat.id).toBe('research')
  expect(stat.text).toBe('Research 2 a day')
  expect(stat.warning).toBe(true)
  expect(stat.breakdown!.rows).toEqual([{ label: 'Royal palace', value: '2' }])
  expect(stat.breakdown!.article).toBe('university')
  const working = act(start(), { type: 'pickResearch', project: 'crop_rotation_1' })
  expect(researchStat(working, rules, player, text).warning).toBe(false)
})

test('the top bar lists each university and the boost', () => {
  let g = start()
  for (const key of ['torvik', 'koskenmaa']) {
    const here = g.provinces[key]!
    g = {
      ...g,
      provinces: {
        ...g.provinces,
        [key]: fullyStaffed(rules, { ...here, buildings: [...here.buildings, 'university'] }),
      },
    }
  }
  g = act(g, { type: 'setResearchBoost', on: true })
  const stat = researchStat(g, rules, player, text)
  expect(stat.text).toBe('Research 16.5 a day')
  expect(stat.breakdown!.rows).toEqual([
    { label: 'Royal palace', value: '2' },
    { label: 'University in Koskenmaa', value: '5' },
    { label: 'University in Torvik', value: '4' },
    { label: 'Gold boost', value: '+5.5' },
  ])
})

test('research notes name each line at its highest level with its total, and say when a cap cuts it', () => {
  const g = withFinishedResearch(start(), rules, player, ['crop_rotation_1', 'crop_rotation_2'])
  expect(researchNotes(g, rules, player, ['building.farm.efficiency'], text)).toEqual([
    'Crop Rotation II: Farm efficiency +20%',
  ])
  expect(researchNotes(start(), rules, player, ['building.farm.efficiency'], text)).toEqual([])
  const workshops = withFinishedResearch(start(), rules, player, ['workshop_methods_1'])
  const over = {
    ...workshops,
    research: {
      ...workshops.research,
      [player]: {
        ...workshops.research[player]!,
        bonuses: { 'building.workshop.efficiency': percent(70) },
      },
    },
  }
  expect(researchNotes(over, rules, player, ['building.workshop.efficiency'], text)).toEqual([
    'Workshop Methods I: Workshop efficiency +10%',
    'Capped: Workshop efficiency +50%',
  ])
})

test('a project set aside shows the research it keeps', () => {
  let g = act(start(), { type: 'pickResearch', project: 'crop_rotation_1' })
  g = {
    ...g,
    research: {
      ...g.research,
      [player]: { ...g.research[player]!, progress: { crop_rotation_1: 3_000_000_000 } },
    },
  }
  g = act(g, { type: 'stopResearch', category: 'production' })
  const cell = tab(g, 'production').lines[0]!.cells[0]!
  expect(cell.state).toBe('open')
  expect(cell.percent).toBe(50)
  expect(cell.tooltip).toContain('3,000 / 6,000')
})

test("a line doesn't name its own earlier level as a need", () => {
  const production = tab(start(), 'production')
  expect(production.lines.find((l) => l.name === 'Crop Rotation')!.needs).toBeNull()
  expect(production.lines.find((l) => l.name === 'Master Artisans')!.needs).toBe(
    'needs Workshop Methods I',
  )
})

test("the top bar's research names a faction bonus", () => {
  const g = start()
  const bonused: GameState = {
    ...g,
    factions: {
      ...g.factions,
      [player]: { ...g.factions[player]!, bonuses: { research: percent(10) } },
    },
  }
  const stat = researchStat(bonused, rules, player, text)
  expect(stat.breakdown!.rows).toEqual([
    { label: 'Royal palace', value: '2' },
    { label: 'Seirone', value: '+0.2' },
  ])
})
