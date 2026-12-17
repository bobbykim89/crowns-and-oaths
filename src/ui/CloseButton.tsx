import { useText } from './content-context'
import { useButtonTooltip } from './settings-context'
import { GameButton } from './GameButton'
import { UI_TEXT } from './text-keys'

/** A panel's close button. Each panel says how it closes, so one never closes the other. */
export function CloseButton({ onClose }: { onClose: () => void }) {
  const text = useText()
  const tooltipFor = useButtonTooltip()
  return (
    <GameButton
      label="×"
      tooltip={tooltipFor(text.t(UI_TEXT.close), 'menu.escape')}
      onPress={onClose}
    />
  )
}
