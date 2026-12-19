import { useState, type ReactNode } from 'react'
import { GameButton } from './GameButton'

interface SplitListProps {
  /** The test ids' prefix: `<prefix>-list`, `<prefix>-<row id>`, `<prefix>-selected`, `<prefix>-half`. */
  prefix: string
  /** One row per regiment or ship, in the army's or fleet's order. */
  rows: readonly { id: string; label: string }[]
  /** Why the army or fleet can't split at all, or null. */
  refusal: string | null
  /** The refusals for nothing ticked and for everything ticked. */
  noneText: string
  allText: string
  selectedLabel: string
  halfLabel: string
  halfTip: string
  /** Splits off the ticked rows, or (null) halves it. */
  onSplit: (ids: readonly string[] | null) => void
  /** More buttons after Split in half, such as a fleet's deep-water split. */
  children?: ReactNode
}

/**
 * The list an army's or fleet's Split opens: a toggle per regiment or ship, Split selected (greyed with none
 * or all ticked) and Split in half. Toggle buttons stand in for checkboxes, so Space stays the pause key.
 */
export function SplitList({
  prefix,
  rows,
  refusal,
  noneText,
  allText,
  selectedLabel,
  halfLabel,
  halfTip,
  onSplit,
  children,
}: SplitListProps) {
  const [ticked, setTicked] = useState<readonly string[]>([])
  // A regiment or ship gone since it was ticked drops out; the list's order is the army's.
  const chosen = rows.filter((r) => ticked.includes(r.id)).map((r) => r.id)
  const selectedRefusal =
    refusal ?? (chosen.length === 0 ? noneText : chosen.length === rows.length ? allText : null)
  const toggle = (id: string) =>
    setTicked(ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id])
  return (
    <div className="split-list" data-testid={`${prefix}-list`}>
      <ul className="military-list">
        {rows.map((r) => (
          <li key={r.id}>
            <GameButton
              label={r.label}
              tooltip={r.label}
              pressed={chosen.includes(r.id)}
              testId={`${prefix}-${r.id}`}
              onPress={() => toggle(r.id)}
            />
          </li>
        ))}
      </ul>
      <div className="army-orders">
        <GameButton
          label={selectedLabel}
          tooltip={selectedRefusal ?? selectedLabel}
          disabled={selectedRefusal !== null}
          testId={`${prefix}-selected`}
          onPress={() => onSplit(chosen)}
        />
        <GameButton
          label={halfLabel}
          tooltip={refusal ?? halfTip}
          disabled={refusal !== null}
          testId={`${prefix}-half`}
          onPress={() => onSplit(null)}
        />
        {children}
      </div>
    </div>
  )
}
