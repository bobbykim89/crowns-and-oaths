import { useText } from './content-context'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'
import { UI_TEXT } from './text-keys'

/** A panel's close button. Each panel says how it closes, so one never closes the other. */
export function CloseButton({ onClose }: { onClose: () => void }) {
  const text = useText()
  return (
    <GameButton
      label="×"
      tooltip={buttonTooltip(text, text.t(UI_TEXT.close), 'menu.escape')}
      onPress={onClose}
    />
  )
}
