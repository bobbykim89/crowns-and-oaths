import type { Country, Province } from '../data/content/game-map'
import { BreakdownView } from './Breakdown'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import type { ProvinceEconomyView } from './economy-view'
import {
  featureNameKey,
  regionNameKey,
  resourceNameKey,
  terrainNameKey,
  UI_TEXT,
} from './text-keys'
import { Tooltip } from './Tooltip'

interface ProvincePanelProps {
  province: Province
  countries: readonly Country[]
  /** Its population, output and buildings; null for sea zones and wasteland. */
  economy: ProvinceEconomyView | null
  /** Clears the selection, which closes the panel. */
  onClose: () => void
}

/**
 * The selected province, sea zone or wasteland, on the left over the map. Land shows its terrain,
 * features, region and owner, then its economy (layout A); a sea zone its terrain; wasteland only that it
 * is wasteland.
 */
export function ProvincePanel({ province, countries, economy, onClose }: ProvincePanelProps) {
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
      {economy && <EconomySections economy={economy} />}
    </aside>
  )
}

/** Province, Produces per month and Buildings, each under a small heading. */
function EconomySections({ economy }: { economy: ProvinceEconomyView }) {
  const { t } = useText()
  return (
    <>
      <section className="province-section">
        <h3>{t(UI_TEXT.provinceSectionProvince)}</h3>
        <p data-testid="province-population">
          {t(UI_TEXT.provincePopulation)}{' '}
          <Tooltip content={<BreakdownView breakdown={economy.population.breakdown} />}>
            <span className="number">{economy.population.text}</span>
          </Tooltip>
        </p>
        <p data-testid="province-infrastructure">
          {t(UI_TEXT.provinceInfrastructure)} {economy.infrastructure}
        </p>
      </section>
      {economy.produces.length > 0 && (
        <section className="province-section">
          <h3>{t(UI_TEXT.provinceSectionProduces)}</h3>
          {economy.produces.map((line) => (
            <p key={line.id} data-testid={`produces-${line.id}`}>
              {t(resourceNameKey(line.id))}{' '}
              {line.breakdown ? (
                <Tooltip content={<BreakdownView breakdown={line.breakdown} />}>
                  <span className="number">{line.text}</span>
                </Tooltip>
              ) : (
                <span className="number">{line.text}</span>
              )}
            </p>
          ))}
        </section>
      )}
      <section className="province-section">
        <h3>{economy.buildings.slotsText}</h3>
        <ul className="building-list">
          {economy.buildings.names.map((name, i) => (
            <li key={`${i}-${name}`}>{name}</li>
          ))}
        </ul>
      </section>
    </>
  )
}
