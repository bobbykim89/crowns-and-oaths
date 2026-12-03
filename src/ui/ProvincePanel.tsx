import type { Country, Province } from '../data/content/game-map'
import { CloseButton } from './CloseButton'

interface ProvincePanelProps {
  province: Province
  countries: readonly Country[]
  /** Clears the selection, which closes the panel. */
  onClose: () => void
}

/** The selected province or sea zone, on the left over the map. */
export function ProvincePanel({ province, countries, onClose }: ProvincePanelProps) {
  const owner = countries.find((c) => c.id === province.owner)?.name ?? 'Unowned'
  const terrain = province.terrain[0]!.toUpperCase() + province.terrain.slice(1)
  return (
    <aside className="panel province-panel" data-testid="province-panel">
      <div className="panel-header">
        <h2>{province.name}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <p>ID {province.id}</p>
      <p>Terrain: {terrain}</p>
      <p>{province.kind === 'sea' ? 'Sea zone' : `Owner: ${owner}`}</p>
    </aside>
  )
}
