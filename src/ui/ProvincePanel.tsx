import type { Country, Province } from '../data/content/game-map'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { featureNameKey, regionNameKey, terrainNameKey, UI_TEXT } from './text-keys'

interface ProvincePanelProps {
  province: Province
  countries: readonly Country[]
  /** Clears the selection, which closes the panel. */
  onClose: () => void
}

/**
 * The selected province, sea zone or wasteland, on the left over the map. Land shows its terrain,
 * features, region and owner; a sea zone its terrain; wasteland only that it is wasteland.
 */
export function ProvincePanel({ province, countries, onClose }: ProvincePanelProps) {
  const { t } = useText()
  const terrain = t(UI_TEXT.provinceTerrain, { terrain: t(terrainNameKey(province.terrain)) })
  const lines: string[] = [t(UI_TEXT.provinceId, { id: province.id })]
  if (province.kind === 'wasteland') {
    lines.push(t(UI_TEXT.wasteland))
  } else if (province.kind === 'sea') {
    lines.push(terrain, t(UI_TEXT.seaZone))
  } else {
    lines.push(terrain)
    if (province.features.length > 0) {
      const features = province.features.map((f) => t(featureNameKey(f)))
      lines.push(t(UI_TEXT.provinceFeatures, { features: features.join(t(UI_TEXT.listSeparator)) }))
    }
    if (province.region !== null) {
      lines.push(t(UI_TEXT.provinceRegion, { region: t(regionNameKey(province.region)) }))
    }
    const owner = countries.find((c) => c.id === province.owner)?.name ?? t(UI_TEXT.unowned)
    lines.push(t(UI_TEXT.provinceOwner, { owner }))
  }
  return (
    <aside className="panel province-panel" data-testid="province-panel" data-map-cover="left">
      <div className="panel-header">
        <h2>{province.name}</h2>
        <CloseButton onClose={onClose} />
      </div>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </aside>
  )
}
