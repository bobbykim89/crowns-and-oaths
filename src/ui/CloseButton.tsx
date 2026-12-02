import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'

/** A panel's close button. Each panel says how it closes, so one never closes the other. */
export function CloseButton({ onClose }: { onClose: () => void }) {
  return <GameButton label="×" tooltip={buttonTooltip('Close', 'menu.escape')} onPress={onClose} />
}
