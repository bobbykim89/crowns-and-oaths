import { GameButton } from './GameButton'

interface DayErrorDialogProps {
  title: string
  help: string
  close: string
  /** The error a day threw. Its message and stack are shown as they are, for the bug report. */
  error: Error
  onClose: () => void
}

/** The error that stopped the clock, over everything, in the game menu's style. */
export function DayErrorDialog({ title, help, close, error, onClose }: DayErrorDialogProps) {
  return (
    <div className="menu-backdrop">
      <div
        className="panel game-menu day-error-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2>{title}</h2>
        <p>{help}</p>
        <pre className="day-error-text">{error.stack ?? error.message}</pre>
        <div className="confirm-buttons">
          <GameButton label={close} tooltip={close} onPress={onClose} />
        </div>
      </div>
    </div>
  )
}
