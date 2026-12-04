import type { ActionId } from '../data/key-bindings'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { panelTitleKey, UI_TEXT } from './text-keys'
import { PANELS, type PanelId } from './ui-state'

interface SidePanelProps {
  panel: PanelId
  onAction: (action: ActionId) => void
}

/** The empty frame of a side panel, on the right over the map. Its phase fills it in. */
export function SidePanel({ panel, onAction }: SidePanelProps) {
  const { t } = useText()
  const info = PANELS.find((p) => p.id === panel)!
  return (
    <aside className="panel side-panel" data-testid="side-panel" data-map-cover="right">
      <div className="panel-header">
        <h2>{t(panelTitleKey(panel))}</h2>
        {/* Its own panel action toggles it closed. */}
        <CloseButton onClose={() => onAction(info.action)} />
      </div>
      <p>{t(UI_TEXT.comingInPhase, { phase: info.phase })}</p>
    </aside>
  )
}
