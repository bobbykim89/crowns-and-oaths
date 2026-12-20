import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import type { CountryClassRow, NonCoreRow } from './economy-view'
import { panelTitleKey, UI_TEXT } from './text-keys'
import { WikiLink } from './wiki-link'

interface EconomyPanelProps {
  /** The player's non-cores, most populous first. */
  nonCores: readonly NonCoreRow[]
  /** The player's people by class across the country, with their tax. */
  classes: readonly CountryClassRow[]
  /** Selects a province, opening its panel. */
  onSelectProvince: (key: string) => void
  onClose: () => void
}

/** The Economy panel (E): the player's classes, and its non-cores, each a row that selects its province. */
export function EconomyPanel({ nonCores, classes, onSelectProvince, onClose }: EconomyPanelProps) {
  const { t } = useText()
  return (
    <aside
      className="panel side-panel economy-panel"
      data-testid="economy-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>{t(panelTitleKey('economy'))}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <section className="province-section">
        <h3>{t(UI_TEXT.economyClasses)}</h3>
        {classes.map((c) => (
          <p key={c.id} data-testid={`economy-class-${c.id}`}>
            {t(UI_TEXT.economyClassLine, { name: c.name, people: c.people, tax: c.tax })}
          </p>
        ))}
      </section>
      <section className="province-section">
        <h3>
          {t(UI_TEXT.economyNonCores)} <WikiLink article="cores" />
        </h3>
        {nonCores.length === 0 ? (
          <p className="muted">{t(UI_TEXT.economyNoNonCores)}</p>
        ) : (
          <ul className="non-cores">
            {nonCores.map((row) => (
              <li key={row.key}>
                <button
                  type="button"
                  className="link-button"
                  data-testid="economy-non-core"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onSelectProvince(row.key)}
                >
                  {row.name} <span className="number">{row.people}</span>{' '}
                  <span className="muted">{row.status}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  )
}
