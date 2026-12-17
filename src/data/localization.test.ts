import { describe, expect, test, vi } from 'vitest'
import { createText, formatGameDate, parseLocalization, widestGameDate } from './localization'

const file = (text: string, path = 'localization/en/ui.yaml') => ({ path, text })

describe('parseLocalization', () => {
  test('nested YAML maps become dotted keys', () => {
    const { table, problems } = parseLocalization([file('ui:\n  menu:\n    resume: Resume\n')])
    expect(problems).toEqual([])
    expect(table.get('ui.menu.resume')).toBe('Resume')
  })

  test('a YAML syntax error names the file and the line', () => {
    const { problems } = parseLocalization([file('a: b\nc: d: e\nf: g\n')])
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(/^localization\/en\/ui\.yaml: line 2: /)
  })

  test('a value that is not text is a problem naming its key', () => {
    const { problems } = parseLocalization([file('count: 12\n')])
    expect(problems).toEqual(['localization/en/ui.yaml: count: must be text; put it in quotes'])
  })

  test('a file that is not a map of keys is a problem', () => {
    const { problems } = parseLocalization([file('- a\n- b\n')])
    expect(problems).toEqual(['localization/en/ui.yaml: (file): must be a map of keys'])
  })

  test('a key defined in two files is a problem naming both', () => {
    const { problems } = parseLocalization([
      file('ui:\n  x: One\n', 'localization/en/a.yaml'),
      file('ui:\n  x: Two\n', 'localization/en/b.yaml'),
    ])
    expect(problems).toEqual([
      'localization/en/b.yaml: ui.x: already defined in localization/en/a.yaml',
    ])
  })
})

describe('createText', () => {
  const table = new Map([
    ['tip', '{name} ({key})'],
    ['s.one', '{count} second'],
    ['s.other', '{count} seconds'],
  ])

  test('dateTime formats a real moment in the language', () => {
    const when = createText(table).dateTime(Date.UTC(2026, 11, 17, 12))
    expect(when).toContain('2026')
    expect(when).toContain('Dec')
  })

  test('t fills named placeholders and leaves unknown ones', () => {
    expect(createText(table).t('tip', { name: 'Economy' })).toBe('Economy ({key})')
  })

  test('a missing key returns the key and reports it once', () => {
    const onMissing = vi.fn()
    const text = createText(table, { onMissing })
    expect(text.t('ui.nope')).toBe('ui.nope')
    expect(text.t('ui.nope')).toBe('ui.nope')
    expect(onMissing).toHaveBeenCalledTimes(1)
    expect(onMissing).toHaveBeenCalledWith('ui.nope')
    expect(text.has('ui.nope')).toBe(false)
    expect(text.has('tip')).toBe(true)
  })

  test('plural picks one or other for English', () => {
    const text = createText(table)
    expect(text.plural('s', 1)).toBe('1 second')
    expect(text.plural('s', 0.5)).toBe('0.5 seconds')
    expect(text.plural('s', 2)).toBe('2 seconds')
  })
})

describe('formatGameDate', () => {
  const months = [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
  ].map((id) => ({ id }))
  const names = (format: string) =>
    new Map([
      ['date.format', format],
      ['calendar.month.march', 'March'],
    ])

  test('formatGameDate follows the date.format key', () => {
    const date = { year: 149, month: 3, day: 14 }
    expect(formatGameDate(createText(names('{day} {month} {year}')), { months }, date)).toBe(
      '14 March 149',
    )
    expect(formatGameDate(createText(names('{month} {day}, {year}')), { months }, date)).toBe(
      'March 14, 149',
    )
  })

  test("widestGameDate is the year's longest date: a two-digit day and the longest month name", () => {
    const text = createText(
      new Map([
        ['date.format', '{day} {month} {year}'],
        ...months.map(
          ({ id }) => [`calendar.month.${id}`, id[0]!.toUpperCase() + id.slice(1)] as const,
        ),
      ]),
    )
    expect(widestGameDate(text, { months }, 149)).toBe('28 September 149')
  })
})

test('numbers use the language format', () => {
  const t = createText(new Map())
  expect(t.number(1210, { decimals: 0 })).toBe('1,210')
  expect(t.number(8.25, { decimals: 1, signed: true })).toBe('+8.3')
  expect(t.number(-24, { decimals: 0, signed: true })).toBe('-24')
  expect(t.number(0, { decimals: 1, signed: true })).toBe('0.0')
})
