import { lexer, type Token } from 'marked'
import { z } from '../data/zod'

/** One wiki article: its header fields and its Markdown body as `marked` tokens. */
export interface WikiArticle {
  /** The file name without `.md`. */
  id: string
  title: string
  topic: string
  /** Sorts articles within their topic. */
  order: number
  keywords: string[]
  tokens: Token[]
}

const headerSchema = z.strictObject({
  title: z.string().min(1),
  topic: z.string().min(1),
  order: z
    .string()
    .regex(/^[1-9]\d*$/, 'must be a whole number from 1')
    .transform(Number),
  keywords: z
    .string()
    .optional()
    .transform((s) =>
      (s ?? '')
        .split(',')
        .map((k) => k.trim())
        .filter((k) => k !== ''),
    ),
})

/**
 * Parses an article file: a header of `key: value` lines between `---` lines, then Markdown. Throws an
 * Error naming the problem when the header is missing or wrong.
 */
export function parseArticle(id: string, source: string): WikiArticle {
  const lines = source.replaceAll('\r\n', '\n').split('\n')
  if (lines[0]?.trim() !== '---') throw new Error('the file must start with a --- header line')
  const end = lines.indexOf('---', 1)
  if (end === -1) throw new Error('the header has no closing --- line')

  const fields: Record<string, string> = {}
  for (const line of lines.slice(1, end)) {
    if (line.trim() === '') continue
    const colon = line.indexOf(':')
    if (colon === -1) throw new Error(`header line "${line}" has no colon`)
    fields[line.slice(0, colon).trim()] = line.slice(colon + 1).trim()
  }

  const header = headerSchema.safeParse(fields)
  if (!header.success) {
    const problems = header.error.issues.map((i) =>
      i.code === 'unrecognized_keys'
        ? `unknown header field ${i.keys.join(', ')}`
        : `header field ${i.path.join('.')}: ${i.message}`,
    )
    throw new Error(problems.join('; '))
  }
  return { id, ...header.data, tokens: lexer(lines.slice(end + 1).join('\n')) }
}
