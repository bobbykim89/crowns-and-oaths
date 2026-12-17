import { useText } from './content-context'
import { GameButton } from './GameButton'
import { UI_TEXT } from './text-keys'

interface YearEndDialogProps {
  onEnd: () => void
  onKeep: () => void
}

/** On 1 January 500, once: end the campaign and see its record, or keep playing. */
export function YearEndDialog({ onEnd, onKeep }: YearEndDialogProps) {
  const { t } = useText()
  const title = t(UI_TEXT.yearEndTitle)
  return (
    <div className="menu-backdrop">
      <div
        className="panel game-menu confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2>{title}</h2>
        <p>{t(UI_TEXT.yearEndText)}</p>
        <div className="confirm-buttons">
          <GameButton
            label={t(UI_TEXT.yearEndEnd)}
            tooltip={t(UI_TEXT.yearEndEnd)}
            onPress={onEnd}
          />
          <GameButton
            label={t(UI_TEXT.yearEndKeep)}
            tooltip={t(UI_TEXT.yearEndKeep)}
            onPress={onKeep}
          />
        </div>
      </div>
    </div>
  )
}
