import type { ActionId } from '../data/key-bindings'
import { CloseButton } from './CloseButton'
import { PANELS, type PanelId } from './ui-state'

interface SidePanelProps {
  panel: PanelId
  onAction: (action: ActionId) => void
}

/** The empty frame of a side panel, on the right over the map. Its phase fills it in. */
export function SidePanel({ panel, onAction }: SidePanelProps) {
  const info = PANELS.find((p) => p.id === panel)!
  return (
    <aside className="panel side-panel" data-testid="side-panel">
      <div className="panel-header">
        <h2>{info.title}</h2>
        {/* Its own panel action toggles it closed. */}
        <CloseButton onClose={() => onAction(info.action)} />
      </div>
      <p>Coming in Phase {info.phase}</p>
    </aside>
  )
}
