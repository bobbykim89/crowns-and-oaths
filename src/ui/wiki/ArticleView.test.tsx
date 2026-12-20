// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { defaultKeys } from '../hotkey-label'
import { loadBaseContent } from '../../../tests/support/base-content'
import { parseArticle } from '../../wiki/article'
import { ContentProvider } from '../content-context'
import { bindingsWith } from '../../data/settings/settings'
import { ArticleView } from './ArticleView'

afterEach(cleanup)

const content = await loadBaseContent()

const header = '---\ntitle: Title\ntopic: controls\norder: 1\n---\n\n'

function view(
  body: string,
  props: { hasArticle?: (id: string) => boolean; onOpen?: (id: string) => void } = {},
) {
  return (
    <ContentProvider content={content}>
      <ArticleView
        article={parseArticle('a', header + body)}
        keys={defaultKeys}
        hasArticle={props.hasArticle ?? (() => true)}
        onOpen={props.onOpen ?? (() => {})}
      />
    </ContentProvider>
  )
}

test('renders headings one level below the title, emphasis, lists and tables', () => {
  render(view('## Part\n\n**B** and *i*\n\n- one\n\n1. first\n\n| A | B |\n|---|---|\n| 1 | 2 |'))
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Title')
  expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Part')
  expect(document.querySelector('strong')?.textContent).toBe('B')
  expect(document.querySelector('em')?.textContent).toBe('i')
  expect(document.querySelectorAll('ul li, ol li')).toHaveLength(2)
  expect(screen.getByRole('table').textContent).toContain('12')
})

test('a wiki link opens its article and never takes focus', () => {
  const opened: string[] = []
  render(view('See [Hotkeys](wiki:hotkeys).', { onOpen: (id) => opened.push(id) }))
  const link = screen.getByText('Hotkeys')
  expect(fireEvent.mouseDown(link)).toBe(false) // default prevented
  fireEvent.click(link)
  expect(opened).toEqual(['hotkeys'])
})

test('a broken link shows as plain text', () => {
  render(view('See [Gone](wiki:gone).', { hasArticle: () => false }))
  expect(screen.getByText('Gone').closest('a, button')).toBeNull()
})

test('key placeholders show every bound key as key caps', () => {
  render(view('Press {key:pan.up}.'))
  expect([...document.querySelectorAll('kbd')].map((k) => k.textContent)).toEqual(['Up', 'W'])
  expect(document.body.textContent).toContain('Up or W')
})

test('placeholders work inside emphasis and table cells', () => {
  render(view('**{key:panel.economy}**\n\n| Key |\n|---|\n| {key:panel.trade} |'))
  expect([...document.querySelectorAll('kbd')].map((k) => k.textContent)).toEqual(['E', 'T'])
})

test('an unknown placeholder shows its source text', () => {
  render(view('Costs {cost:farm}.'))
  expect(document.body.textContent).toContain('{cost:farm}')
})

test('the hotkeys table lists actions, keys and coming notes', () => {
  render(view('{table:hotkeys}'))
  const row = screen.getByText('Quick save').closest('tr')!
  expect(row.textContent).toContain('Ctrl+S')
  expect(row.textContent).not.toContain('Coming')
})

test('raw HTML is shown as text, never as markup', () => {
  render(view('<b>bold</b>\n\n<div>block</div>'))
  expect(document.querySelector('b, div div')).toBeNull()
  expect(document.body.textContent).toContain('<b>')
})

test('an inherited name in a key placeholder shows its source text', () => {
  render(view('Press {key:toString}.'))
  expect(document.body.textContent).toContain('{key:toString}')
  expect(document.querySelector('kbd')).toBeNull()
})

test('the speeds table and start date render from the data', () => {
  render(view('{date:start}\n\n{table:speeds}'))
  expect(document.body.textContent).toContain('1 January 149')
  expect(screen.getByText('x1').closest('tr')!.textContent).toContain('2 seconds')
})

test('the terrains table lists every terrain from the data, with its map color', () => {
  render(view('{table:terrains}'))
  const rows = [...document.querySelectorAll('.terrains-table tbody tr')]
  expect(rows.map((r) => r.querySelector('td:last-child')?.textContent)).toEqual([
    'Plains',
    'Hills',
    'Forest',
    'Mountains',
    'Desert',
    'Jungle',
    'Marsh',
    'Sea',
  ])
  const swatch = rows[0]!.querySelector<HTMLElement>('.terrain-swatch')!
  expect(swatch.style.backgroundColor).toBe('rgb(155, 191, 106)')
})

test('the countries table lists every country with its capital, provinces and whether it is playable', () => {
  render(view('{table:countries}'))
  const headings = [...document.querySelectorAll('.countries-table thead th')]
  expect(headings.map((h) => h.textContent)).toEqual([
    'Country',
    'Capital',
    'Provinces',
    'Playable',
  ])
  const rows = [...document.querySelectorAll('.countries-table tbody tr')]
  expect(rows).toHaveLength(content.map.countries.length)
  const first = content.map.countries[0]!
  const cells = [...rows[0]!.querySelectorAll('td')].map((td) => td.textContent)
  expect(cells[0]).toBe(first.name)
  expect(cells[3]).toBe(first.playable ? 'Yes' : 'No')
  expect(rows[0]!.querySelector<HTMLElement>('.country-swatch')).not.toBeNull()
})

test("the buildings table shows each building's costs from the data", () => {
  render(view('{table:buildings}'))
  const headings = [...document.querySelectorAll('.buildings-table thead th')]
  expect(headings.map((h) => h.textContent)).toEqual([
    'Building',
    'Effect',
    'Where',
    'Gold',
    'Goods',
    'Days',
    'Upkeep',
    'Jobs',
  ])
  const rows = [...document.querySelectorAll('.buildings-table tbody tr')]
  expect(rows).toHaveLength(content.rules.buildings.length + 1)
  const cells = (i: number) => [...rows[i]!.querySelectorAll('td')].map((td) => td.textContent)
  const tax = content.rules.buildings.findIndex((b) => b.id === 'tax_office')
  expect(cells(tax)).toEqual([
    'Tax office',
    expect.any(String),
    expect.any(String),
    '100',
    '50',
    '180',
    '0.5 a month',
    '2,000 elites',
  ])
  const palace = content.rules.buildings.findIndex((b) => b.id === 'royal_palace')
  expect(cells(palace)[7]).toBe('2,000 middle class, 1,000 elites')
  const mine = content.rules.buildings.findIndex((b) => b.id === 'mine')
  expect(cells(mine)[7]).toBe('10,000 low-wage')
  expect(cells(rows.length - 1).slice(3)).toEqual([
    '50 × new level',
    '20 × new level',
    '180',
    '',
    '',
  ])
})

test("the Hotkeys table and {key:} show the player's keys", () => {
  const keys = {
    bindings: bindingsWith({ 'panel.economy': [{ key: 'k' }] }),
    layout: new Map([['KeyW', 'z']]),
  }
  render(
    <ContentProvider content={content}>
      <ArticleView
        article={parseArticle(
          'a',
          header + 'Open with {key:panel.economy}, pan with {key:pan.up}.\n\n{table:hotkeys}',
        )}
        keys={keys}
        hasArticle={() => true}
        onOpen={() => {}}
      />
    </ContentProvider>,
  )
  const caps = (selector: string) =>
    [...document.querySelectorAll(selector)].map((e) => e.textContent).join(' ')
  expect(caps('p kbd')).toBe('K Up Z')
  const economyRow = screen.getByRole('row', { name: /Open Economy/ })
  expect(economyRow.textContent).toContain('K')
  expect(economyRow.textContent).not.toMatch(/\bE\b/)
})
