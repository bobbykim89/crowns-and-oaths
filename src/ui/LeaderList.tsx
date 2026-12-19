import { useState } from 'react'
import type { Command } from '../sim'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import type { LeaderChoice } from './military-view'
import { UI_TEXT } from './text-keys'

interface LeaderListProps {
  /** The test ids' prefix: the line is `<prefix>`, each row `<prefix>-<id>` or `<prefix>-none`. */
  prefix: string
  /** The open list's test id. */
  listId: string
  /** The commander or admiral now, or "No commander". */
  line: string
  leaders: readonly LeaderChoice[]
  onCommand: (command: Command) => void
}

/**
 * An army's commander or a fleet's admiral as a button that opens the list to choose from: every one hired,
 * where they lead now, and the none row. The current choice is pressed; a refused one is greyed with why.
 */
export function LeaderList({ prefix, listId, line, leaders, onCommand }: LeaderListProps) {
  const { t } = useText()
  const [open, setOpen] = useState(false)
  return (
    <>
      <GameButton
        label={line}
        tooltip={t(UI_TEXT.militaryLeaderTip)}
        pressed={open}
        testId={prefix}
        onPress={() => setOpen(!open)}
      />
      {open && (
        <ul className="military-list" data-testid={listId}>
          {leaders.map((l) => {
            const label = l.where === '' ? l.text : `${l.text} · ${l.where}`
            return (
              <li key={l.id ?? 'none'}>
                <GameButton
                  label={label}
                  tooltip={l.refusal ?? label}
                  pressed={l.current}
                  disabled={l.command === null || l.refusal !== null}
                  testId={`${prefix}-${l.id ?? 'none'}`}
                  onPress={() => l.command && onCommand(l.command)}
                />
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
