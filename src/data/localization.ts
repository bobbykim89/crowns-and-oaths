import { isMap, isScalar, parseDocument, type Node } from 'yaml'
import type { GameDate } from '../sim'

// Visible text lives in YAML files, one folder per language, as nested maps of keys. Nested maps flatten to
// dotted keys: `ui: { menu: { resume: Resume } }` is the key `ui.menu.resume`.

/** Every key and its text, for one language. */
export type TextTable = ReadonlyMap<string, string>

/** A localization file: its pack-relative path and its text. */
export interface LocalizationFile {
  path: string
  text: string
}

/** Reads the files into one table. Every problem is reported, each as "file: key: message". */
export function parseLocalization(files: readonly LocalizationFile[]): {
  table: TextTable
  problems: string[]
} {
  const table = new Map<string, string>()
  const definedIn = new Map<string, string>()
  const problems: string[] = []

  for (const { path, text } of files) {
    const doc = parseDocument(text)
    const error = doc.errors[0]
    if (error) {
      const line = error.linePos?.[0].line
      problems.push(`${path}: ${line === undefined ? '(file)' : `line ${line}`}: ${error.message}`)
      continue
    }
    if (doc.contents === null) continue // an empty file defines nothing
    if (!isMap(doc.contents)) {
      problems.push(`${path}: (file): must be a map of keys`)
      continue
    }
    const visit = (node: Node | null, key: string) => {
      if (isMap(node)) {
        for (const pair of node.items) {
          const name = isScalar(pair.key) ? String(pair.key.value) : String(pair.key)
          visit(pair.value as Node | null, key === '' ? name : `${key}.${name}`)
        }
      } else if (isScalar(node) && typeof node.value === 'string') {
        const earlier = definedIn.get(key)
        if (earlier !== undefined) {
          problems.push(`${path}: ${key}: already defined in ${earlier}`)
          return
        }
        definedIn.set(key, path)
        table.set(key, node.value)
      } else {
        problems.push(`${path}: ${key}: must be text; put it in quotes`)
      }
    }
    visit(doc.contents, '')
  }
  return { table, problems }
}

/** Values for a text's named placeholders, such as `{name}`. */
export type TextParams = Readonly<Record<string, string | number>>

/** Looks text up by key in one language. */
export interface Text {
  /** The text for a key with its placeholders filled. A missing key returns the key itself. */
  t(key: string, params?: TextParams): string
  /**
   * The plural form for `count`: `${key}.one`, `${key}.other` and so on, chosen by the language's plural
   * rules, falling back to `${key}.other`. Fills `{count}`.
   */
  plural(key: string, count: number, params?: TextParams): string
  has(key: string): boolean
  /** A number in the language's format, e.g. 1,210 or +8.2. `signed` shows + on positives (none on 0). */
  number(value: number, options: { decimals: number; signed?: boolean }): string
  /** A real moment (milliseconds since 1970) as the language writes a date and time, e.g. "17 Dec 2026, 12:00". */
  dateTime(ms: number): string
}

const fill = (text: string, params: TextParams | undefined) =>
  params === undefined
    ? text
    : text.replace(/\{(\w+)\}/g, (whole, name: string) =>
        Object.hasOwn(params, name) ? String(params[name]) : whole,
      )

/**
 * Text for one language. A key that's missing is shown as the key itself, never a crash, and reported once
 * through `onMissing` (by default to the console).
 */
export function createText(
  table: TextTable,
  options: { language?: string; onMissing?: (key: string) => void } = {},
): Text {
  const { language = 'en', onMissing = (key) => console.error(`Missing text for "${key}"`) } =
    options
  const reported = new Set<string>()
  const plurals = new Intl.PluralRules(language)
  const formats = new Map<string, Intl.NumberFormat>()
  const moments = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
  const t = (key: string, params?: TextParams): string => {
    const text = table.get(key)
    if (text !== undefined) return fill(text, params)
    if (!reported.has(key)) {
      reported.add(key)
      onMissing(key)
    }
    return key
  }
  return {
    t,
    plural(key, count, params) {
      const form = `${key}.${plurals.select(count)}`
      return t(table.has(form) ? form : `${key}.other`, { ...params, count })
    },
    has: (key) => table.has(key),
    number(value, { decimals, signed = false }) {
      const id = `${decimals}:${signed}`
      let format = formats.get(id)
      if (format === undefined) {
        format = new Intl.NumberFormat(language, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
          signDisplay: signed ? 'exceptZero' : 'auto',
        })
        formats.set(id, format)
      }
      return format.format(value)
    },
    dateTime: (ms) => moments.format(ms),
  }
}

/** A date as the player reads it, in the order the language's `date.format` gives, e.g. "14 March 149". */
export function formatGameDate(
  text: Text,
  calendar: { months: readonly { id: string }[] },
  date: GameDate,
): string {
  const month = text.t(`calendar.month.${calendar.months[date.month - 1]!.id}`)
  return text.t('date.format', { day: date.day, month, year: date.year })
}

/**
 * The year's longest date as text, a two-digit day in the longest-named month (e.g. "28 September 149"): the
 * room the top bar keeps for the date, so the speed buttons beside it hold still as the months change.
 */
export function widestGameDate(
  text: Text,
  calendar: { months: readonly { id: string }[] },
  year: number,
): string {
  return calendar.months
    .map((_, i) => formatGameDate(text, calendar, { year, month: i + 1, day: 28 }))
    .reduce((widest, date) => (date.length > widest.length ? date : widest))
}
