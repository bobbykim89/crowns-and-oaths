import type { GameContent } from '../data/content/load-content'
import { formatGameDate } from '../data/localization'
import { readHeader, saveRefusal, type SaveRefusal, type SaveStamp } from '../data/saves/save-file'
import type { RawSaveEntry } from '../app/save-api'
import { fromDayNumber, type GameState } from '../sim'
import { countryName } from './country-name'
import { UI_TEXT } from './text-keys'

/** One save in the Load list, as the player reads it. */
export interface SaveRow {
  file: string
  /** Its name, or "Unreadable save". */
  name: string
  /** Its country's name; null when unreadable. */
  country: string | null
  /** Its in-game date; null when unreadable. */
  date: string | null
  /** "Saved {when}", in real time; null when unreadable. */
  savedAt: string | null
  /** "Quick save" or "Autosave"; null for a named save. */
  kind: string | null
  /** Why it can't load; null when it can. */
  refusal: string | null
  /** When it was saved, for sorting: unreadable saves sort last. */
  newest: number
}

/** The reason a save can't load, as the player reads it. */
export function refusalText(content: GameContent, refusal: SaveRefusal): string {
  const { t } = content.text
  if (refusal.kind === 'version') return t(UI_TEXT.savesRefusedVersion, refusal)
  if (refusal.kind === 'pack') return t(UI_TEXT.savesRefusedPack, refusal)
  if (refusal.kind === 'build') return t(UI_TEXT.savesRefusedBuild)
  return t(UI_TEXT.savesRefusedDamaged)
}

/** The saves in `entries` as rows, newest first; this build (`stamp`) decides which can load. */
export function saveRows(
  entries: readonly RawSaveEntry[],
  content: GameContent,
  stamp: SaveStamp,
): SaveRow[] {
  const { text, rules } = content
  const { t } = text
  const rows = entries.map((entry): SaveRow => {
    const header = readHeader(entry.header)
    const refusal = saveRefusal(entry.header, stamp)
    const reason = refusal === null ? null : refusalText(content, refusal)
    if (header === null) {
      return {
        file: entry.file,
        name: t(UI_TEXT.savesUnreadable),
        country: null,
        date: null,
        savedAt: null,
        kind: null,
        refusal: reason,
        newest: -Infinity,
      }
    }
    return {
      file: entry.file,
      name: header.name,
      country: t(`country.${header.country}.name`),
      date: formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, header.day)),
      savedAt: t(UI_TEXT.savesSavedAt, { when: text.dateTime(header.savedAt) }),
      kind:
        header.kind === 'quick'
          ? t(UI_TEXT.savesQuick)
          : header.kind === 'auto'
            ? t(UI_TEXT.savesAuto)
            : null,
      refusal: reason,
      newest: header.savedAt,
    }
  })
  return rows.sort((a, b) => b.newest - a.newest || a.file.localeCompare(b.file))
}

/** A new save's name at first: the country and the date, e.g. "Seirone, 1 January 149". */
export function defaultSaveName(game: GameState, content: GameContent): string {
  const { text, rules } = content
  return text.t(UI_TEXT.savesDefaultName, {
    country: countryName(game, text, game.player ?? ''),
    date: formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, game.day)),
  })
}
