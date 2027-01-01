import type { LuxuryKind } from '../data/content/game-map'
import { useText } from './content-context'
import { UI_TEXT } from './text-keys'

/** The Luxuries map mode's legend, over the map: each kind beside its color. */
export function LuxuryLegend({ kinds }: { kinds: readonly LuxuryKind[] }) {
  const { t } = useText()
  return (
    <ul
      className="luxury-legend"
      data-testid="luxury-legend"
      aria-label={t(UI_TEXT.luxuryLegendName)}
    >
      {kinds.map((kind) => (
        <li key={kind.id}>
          <span className="luxury-swatch" style={{ backgroundColor: kind.color }} />
          {kind.name}
        </li>
      ))}
    </ul>
  )
}
