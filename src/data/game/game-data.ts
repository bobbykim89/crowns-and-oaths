import type { GameRules } from '../../sim'
import { z } from '../zod'
import calendarJson from './calendar.json'
import speedsJson from './speeds.json'

/** Days per second at speeds x1 to x5. */
export type SpeedTable = readonly [number, number, number, number, number]

/** The game data the app loads at startup: the rules' data, and the clock's speeds. */
export interface GameData {
  rules: GameRules
  speeds: SpeedTable
}

const whole = z.number().int()

const calendarSchema = z
  .strictObject({
    startDate: z.strictObject({ year: whole.min(1), month: whole.min(1), day: whole.min(1) }),
    months: z
      .array(z.strictObject({ name: z.string().min(1), days: whole.min(28).max(31) }))
      .length(12),
  })
  .superRefine((cal, ctx) => {
    const total = cal.months.reduce((sum, m) => sum + m.days, 0)
    if (total !== 365) {
      ctx.addIssue({
        code: 'custom',
        path: ['months'],
        message: `the year must have 365 days, not ${total}`,
      })
    }
    const { month, day } = cal.startDate
    const length = cal.months[month - 1]?.days
    if (length === undefined || day > length) {
      ctx.addIssue({
        code: 'custom',
        path: ['startDate'],
        message: 'this date is not in the calendar',
      })
    }
  })

const speed = z.number().positive()
const speedsSchema = z
  .strictObject({ daysPerSecond: z.tuple([speed, speed, speed, speed, speed]) })
  .superRefine((s, ctx) => {
    if (s.daysPerSecond.some((v, i) => i > 0 && v <= s.daysPerSecond[i - 1]!)) {
      ctx.addIssue({
        code: 'custom',
        path: ['daysPerSecond'],
        message: 'speeds must be strictly increasing from x1 to x5',
      })
    }
  })

function parse<T>(file: string, schema: z.ZodType<T>, json: unknown): T {
  const result = schema.safeParse(json)
  if (result.success) return result.data
  const problems = result.error.issues.map(
    (i) => `${file}: ${i.path.join('.') || '(file)'}: ${i.message}`,
  )
  throw new Error(problems.join('\n'))
}

/** Checks both data files. Throws, naming the file and the field, when either is wrong. */
export function parseGameData(calendar: unknown, speeds: unknown): GameData {
  const cal = parse('calendar.json', calendarSchema, calendar)
  const spd = parse('speeds.json', speedsSchema, speeds)
  return {
    rules: { calendar: { months: cal.months }, startDate: cal.startDate },
    speeds: spd.daysPerSecond,
  }
}

/** The bundled game data, checked once at startup. */
export const gameData: GameData = parseGameData(calendarJson, speedsJson)
