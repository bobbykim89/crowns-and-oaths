import type { Country, Province } from '../data/content/game-map'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { terrainNameKey, UI_TEXT } from './text-keys'

interface ProvincePanelProps {
  province: Province
  countries: readonly Country[]
  /** Clears the selection, which closes the panel. */
  onClose: () => void
}

/** The selected province or sea zone, on the left over the map. */
export function ProvincePanel({ province, countries, onClose }: ProvincePanelProps) {
  const { t } = useText()
  const owner = countries.find((c) => c.id === province.owner)?.name ?? t(UI_TEXT.unowned)
  return (
    <aside className="panel province-panel" data-testid="province-panel">
      <div className="panel-header">
        <h2>{province.name}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <p>{t(UI_TEXT.provinceId, { id: province.id })}</p>
      <p>{t(UI_TEXT.provinceTerrain, { terrain: t(terrainNameKey(province.terrain)) })}</p>
      <p>{province.kind === 'sea' ? t(UI_TEXT.seaZone) : t(UI_TEXT.provinceOwner, { owner })}</p>
    </aside>
  )
}
