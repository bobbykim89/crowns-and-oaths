import { GameButton } from './GameButton'

interface ConfirmDialogProps {
  /** The question, which also names the dialog. */
  question: string
  yes: string
  no: string
  onYes: () => void
  onNo: () => void
}

/** A question with two answers, over everything, in the game menu's style. */
export function ConfirmDialog({ question, yes, no, onYes, onNo }: ConfirmDialogProps) {
  return (
    <div className="menu-backdrop">
      <div
        className="panel game-menu confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={question}
      >
        <p>{question}</p>
        <div className="confirm-buttons">
          <GameButton label={yes} tooltip={yes} onPress={onYes} />
          <GameButton label={no} tooltip={no} onPress={onNo} />
        </div>
      </div>
    </div>
  )
}
