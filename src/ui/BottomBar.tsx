import type { ActionId } from '../data/key-bindings'
import type { MapModeId } from '../render/map-modes'
import { comingNote } from './action-info'
import { useText } from './content-context'
import { useButtonTooltip } from './settings-context'
import { GameButton } from './GameButton'
import { mapModeNameKey, panelTitleKey, UI_TEXT } from './text-keys'
import { PANELS, type UiState } from './ui-state'

/** A working mode's legend, given in its button's tooltip. */
const LEGENDS: Partial<Record<ActionId, string>> = {
  'mapMode.tradeRoutes': UI_TEXT.mapModeTradeRoutesLegend,
  'mapMode.navalDominance': UI_TEXT.mapModeNavalDominanceLegend,
  'mapMode.relationship': UI_TEXT.mapModeRelationshipLegend,
  'mapMode.legitimacy': UI_TEXT.mapModeLegitimacyLegend,
  'mapMode.luxuries': UI_TEXT.mapModeLuxuriesLegend,
}

const MAP_MODE_BUTTONS: readonly { action: ActionId; mode?: MapModeId }[] = [
  { action: 'mapMode.political', mode: 'political' },
  { action: 'mapMode.terrain', mode: 'terrain' },
  { action: 'mapMode.tradeRoutes', mode: 'tradeRoutes' },
  { action: 'mapMode.navalDominance', mode: 'navalDominance' },
  { action: 'mapMode.relationship', mode: 'relationship' },
  { action: 'mapMode.stability', mode: 'stability' },
  { action: 'mapMode.legitimacy', mode: 'legitimacy' },
  { action: 'mapMode.luxuries', mode: 'luxuries' },
]

interface BottomBarProps {
  state: UiState
  /** Whether the player's faction has a regional meter: only then is there a Legitimacy map mode. */
  regionalMeter?: boolean
  onAction: (action: ActionId) => void
}

/** One button per side panel on the left; the map-mode buttons on the right. */
export function BottomBar({ state, regionalMeter = false, onAction }: BottomBarProps) {
  const text = useText()
  const tooltipFor = useButtonTooltip()
  const { t } = text
  return (
    <footer className="bottom-bar">
      <nav className="bottom-bar-panels" aria-label={t(UI_TEXT.panelsNav)}>
        {PANELS.map((panel) => {
          const title = t(panelTitleKey(panel.id))
          return (
            <GameButton
              key={panel.id}
              label={title}
              tooltip={tooltipFor(title, panel.action)}
              pressed={state.openPanel === panel.id}
              onPress={() => onAction(panel.action)}
            />
          )
        })}
      </nav>
      <nav className="bottom-bar-modes" aria-label={t(UI_TEXT.mapModesNav)}>
        <span>{t(UI_TEXT.mapModesLabel)}</span>
        {MAP_MODE_BUTTONS.filter((b) => regionalMeter || b.mode !== 'legitimacy').map((b) => {
          const name = t(mapModeNameKey(b.action))
          const note = LEGENDS[b.action] ?? comingNote(b.action)
          return (
            <GameButton
              key={b.action}
              label={name}
              tooltip={tooltipFor(name, b.action, note === null ? undefined : t(note))}
              disabled={!b.mode}
              pressed={b.mode ? state.mapMode === b.mode : undefined}
              onPress={() => onAction(b.action)}
            />
          )
        })}
      </nav>
    </footer>
  )
}
