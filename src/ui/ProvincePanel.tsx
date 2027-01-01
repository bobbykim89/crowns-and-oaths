import type { Country, Province } from '../data/content/game-map'
import type { Command } from '../sim'
import { BreakdownView } from './Breakdown'
import { CloseButton } from './CloseButton'
import type { ColonyView } from './colony-view'
import { useText } from './content-context'
import type { ProvinceEconomyView } from './economy-view'
import { GameButton } from './GameButton'
import type { RecruitOption } from './military-view'
import type { MilitaryPortView, ShipyardView } from './navy-view'
import {
  featureNameKey,
  shipNameKey,
  panelTitleKey,
  provinceTabKey,
  regionNameKey,
  resourceNameKey,
  terrainNameKey,
  UI_TEXT,
} from './text-keys'
import { Tooltip } from './Tooltip'
import type { ProvinceTab } from './ui-state'
import { WikiLink } from './wiki-link'

interface ProvincePanelProps {
  province: Province
  /** Its owner in the game state (the map data keeps the scenario's); null for unowned land. */
  owner: string | null
  countries: readonly Country[]
  /** The owner's name as the game shows it (a style's, such as the Kush Empire); else the map's. */
  ownerName?: string | null
  /** Its population, output and buildings; null for sea zones and wasteland. */
  economy: ProvinceEconomyView | null
  /** Another country's land: its owner's relationship with the player, and a link to the Diplomacy panel. */
  foreign?: { relation: string; onOpenDiplomacy: () => void } | null
  /** The units to recruit here; null unless it is the player's own province and not in revolt. */
  recruit?: RecruitOption[] | null
  /** The shipyard here; null unless it is the player's own province with a shipyard. */
  shipyard?: ShipyardView | null
  /** The military port here; null unless it is the player's own province with a military port. */
  port?: MilitaryPortView | null
  /** A colony's line, or native land's Explore or Settle; null unless the player colonizes. */
  colony?: ColonyView | null
  /** Clears the selection, which closes the panel. */
  onClose: () => void
  /** Gives the player's command: build, raise infrastructure or recruit, here. */
  onCommand: (command: Command) => void
  /** Asks the player `question` before giving `command` (cancelling an integration, demolishing). */
  onConfirm?: (question: string, command: Command) => void
  /** The player's own land: it shows the tab row. */
  own?: boolean
  /** The tab chosen; a tab this province lacks shows Overview. */
  tab?: ProvinceTab
  onTab?: (tab: ProvinceTab) => void
  /** The armies standing here, for the Army tab. */
  armies?: readonly { id: string; title: string; soldiersText: string }[] | null
  /** Shows an army from the Army tab. */
  onSelectArmy?: (army: string) => void
}

/**
 * The selected province, sea zone or wasteland, on the left over the map. Land shows its terrain,
 * features, region and owner, then its economy (layout A); a sea zone its terrain; wasteland only that it
 * is wasteland. The player's own land is in tabs: Overview, Buildings, Army and (on a shore) Navy.
 */
export function ProvincePanel({
  province,
  owner,
  countries,
  ownerName = null,
  economy,
  foreign = null,
  recruit = null,
  shipyard = null,
  port = null,
  colony = null,
  onClose,
  onCommand,
  onConfirm = () => {},
  own = false,
  tab = 'overview',
  onTab = () => {},
  armies = null,
  onSelectArmy = () => {},
}: ProvincePanelProps) {
  const { t } = useText()
  const tabs: ProvinceTab[] = own
    ? [
        'overview',
        'buildings',
        'army',
        ...(province.features.includes('shore') ? ['navy' as const] : []),
      ]
    : ['overview']
  // A tab this province lacks falls back to Overview, and the choice stays for the next province.
  const shown = tabs.includes(tab) ? tab : 'overview'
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
    const shown = ownerName ?? countries.find((c) => c.id === owner)?.name ?? t(UI_TEXT.unowned)
    lines.push(t(UI_TEXT.provinceOwner, { owner: shown }))
  }
  return (
    <aside className="panel province-panel" data-testid="province-panel" data-map-cover="left">
      <div className="panel-header">
        <h2>{province.name}</h2>
        <CloseButton onClose={onClose} />
      </div>
      {own && (
        <div className="province-tabs" role="tablist" data-testid="province-tabs">
          {tabs.map((id) => (
            <GameButton
              key={id}
              label={t(provinceTabKey(id))}
              tooltip={t(provinceTabKey(id))}
              pressed={shown === id}
              testId={`province-tab-${id}`}
              onPress={() => onTab(id)}
            />
          ))}
        </div>
      )}
      {shown === 'overview' && (
        <OverviewTab
          lines={lines}
          foreign={foreign}
          economy={economy}
          colony={colony}
          provinceKey={province.key}
          onCommand={onCommand}
          onConfirm={onConfirm}
        />
      )}
      {shown === 'buildings' && economy && (
        <BuildingSections
          economy={economy}
          provinceKey={province.key}
          onCommand={onCommand}
          onConfirm={onConfirm}
        />
      )}
      {shown === 'army' && (
        <ArmyTab
          recruit={recruit}
          armies={armies ?? []}
          provinceKey={province.key}
          onCommand={onCommand}
          onSelectArmy={onSelectArmy}
        />
      )}
      {shown === 'navy' && (
        <NavyTab shipyard={shipyard} port={port} provinceKey={province.key} onCommand={onCommand} />
      )}
    </aside>
  )
}

/** Overview: the header lines, the relation and Diplomacy, the Province section, Produces and the colony. */
function OverviewTab({
  lines,
  foreign,
  economy,
  colony,
  provinceKey,
  onCommand,
  onConfirm,
}: {
  lines: readonly string[]
  foreign: ProvincePanelProps['foreign']
  economy: ProvinceEconomyView | null
  colony: ColonyView | null
  provinceKey: string
  onCommand: (command: Command) => void
  onConfirm: (question: string, command: Command) => void
}) {
  const { t } = useText()
  return (
    <>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {foreign && (
        <p className="province-relation">
          {foreign.relation}{' '}
          <GameButton
            label={t(UI_TEXT.provinceDiplomacy)}
            tooltip={t(panelTitleKey('diplomacy'))}
            testId="province-diplomacy"
            onPress={foreign.onOpenDiplomacy}
          />
        </p>
      )}
      {economy && (
        <ProvinceSections
          economy={economy}
          provinceKey={provinceKey}
          onCommand={onCommand}
          onConfirm={onConfirm}
        />
      )}
      {colony && (
        <section className="province-section" data-testid="colony-section">
          {colony.heading === 'settle' ? (
            <h3>
              {t(UI_TEXT.settleHeading)} <WikiLink article="settling" />
            </h3>
          ) : (
            <h3>
              {t(UI_TEXT.colonyHeading)} <WikiLink article="colonization" />
            </h3>
          )}
          {colony.line !== null && <p>{colony.line}</p>}
          {colony.status !== null && <p>{colony.status}</p>}
          {colony.action && (
            <GameButton
              label={t(UI_TEXT.colonyButton, {
                action: colony.action.label,
                cost: colony.action.cost,
              })}
              tooltip={
                colony.action.refusal === null
                  ? colony.action.cost
                  : `${colony.action.refusal}\n${colony.action.cost}`
              }
              disabled={colony.action.refusal !== null}
              testId="colony-action"
              onPress={() => colony.action && onCommand(colony.action.command)}
            />
          )}
        </section>
      )}
    </>
  )
}

/** Navy: the shipyard and the military port, or what to build for each. */
function NavyTab({
  shipyard,
  port,
  provinceKey,
  onCommand,
}: {
  shipyard: ShipyardView | null
  port: MilitaryPortView | null
  provinceKey: string
  onCommand: (command: Command) => void
}) {
  const { t } = useText()
  return (
    <>
      {!shipyard && (
        <p className="muted" data-testid="shipyard-needed">
          {t(UI_TEXT.provinceNeedsShipyard)}
        </p>
      )}
      {shipyard && (
        <section className="province-section">
          <h3>
            {t(UI_TEXT.navyShipyardHeading)} <WikiLink article="ships" />
          </h3>
          <div className="recruit-list">
            {shipyard.build.map((option) => (
              <GameButton
                key={option.ship}
                label={option.label}
                tooltip={option.refusal ?? [option.label, ...shipyard.research].join('\n')}
                disabled={option.refusal !== null}
                testId={`build-ship-${option.ship}`}
                onPress={() =>
                  onCommand({ type: 'buildShip', province: provinceKey, ship: option.ship })
                }
              />
            ))}
          </div>
          {shipyard.research.length > 0 && (
            <p className="muted" data-testid="shipyard-research">
              {shipyard.research.join(t(UI_TEXT.listSeparator))}
            </p>
          )}
          <ul className="military-list">
            {shipyard.queue.map((q) => (
              <li key={q.order} className="military-row">
                <span>{q.text}</span>
                <GameButton
                  label={t(UI_TEXT.navyCancel)}
                  tooltip={t(UI_TEXT.navyCancel)}
                  testId={`cancel-ship-${q.order}`}
                  onPress={() => onCommand({ type: 'cancelShip', order: q.order })}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      {port && (
        <section className="province-section">
          <h3>
            {t(UI_TEXT.navyPortHeading)} <WikiLink article="fleets" />
          </h3>
          <p data-testid="port-warships">{port.warships}</p>
          {port.research.length > 0 && (
            <p className="muted" data-testid="port-research">
              {port.research.join(t(UI_TEXT.listSeparator))}
            </p>
          )}
          {port.waiting !== null && <p className="muted">{port.waiting}</p>}
          <div className="recruit-list">
            {port.refit.map((option) => (
              <GameButton
                key={option.ship}
                label={option.label}
                tooltip={option.refusal ?? option.label}
                disabled={option.refusal !== null}
                testId={`refit-${option.ship}`}
                onPress={() =>
                  onCommand({ type: 'refitShip', province: provinceKey, ship: option.ship })
                }
              />
            ))}
          </div>
          <ul className="military-list">
            {port.targets.map((target) => {
              const set = (count: number) =>
                onCommand({ type: 'setShipTarget', port: provinceKey, ship: target.ship, count })
              return (
                <li key={target.ship} className="military-row">
                  <span>
                    {t(UI_TEXT.navyTarget, {
                      ship: t(shipNameKey(target.ship)),
                      count: target.count,
                    })}
                  </span>
                  <GameButton
                    label="−"
                    tooltip={t(UI_TEXT.navyFewer)}
                    disabled={target.count === 0}
                    testId={`target-${target.ship}-minus`}
                    onPress={() => set(target.count - 1)}
                  />
                  <GameButton
                    label="+"
                    tooltip={target.more ?? t(UI_TEXT.navyMore)}
                    disabled={target.more !== null}
                    testId={`target-${target.ship}-plus`}
                    onPress={() => set(target.count + 1)}
                  />
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {!port && (
        <p className="muted" data-testid="port-needed">
          {t(UI_TEXT.provinceNeedsMilitaryPort)}
        </p>
      )}
    </>
  )
}

/** Army: Recruit, and the armies standing here. */
function ArmyTab({
  recruit,
  armies,
  provinceKey,
  onCommand,
  onSelectArmy,
}: {
  recruit: RecruitOption[] | null
  armies: readonly { id: string; title: string; soldiersText: string }[]
  provinceKey: string
  onCommand: (command: Command) => void
  onSelectArmy: (army: string) => void
}) {
  const { t } = useText()
  return (
    <>
      {recruit && (
        <section className="province-section">
          <h3>
            {t(UI_TEXT.militaryRecruitHeading)} <WikiLink article="recruiting" />
          </h3>
          <div className="recruit-list">
            {recruit.map((option) => (
              <GameButton
                key={option.unit}
                label={t(UI_TEXT.militaryRecruitButton, {
                  name: option.name,
                  cost: option.costText,
                })}
                tooltip={
                  option.refusal === null ? option.tooltip : `${option.refusal}\n${option.tooltip}`
                }
                disabled={option.refusal !== null}
                testId={`recruit-${option.unit}`}
                onPress={() =>
                  onCommand({ type: 'recruit', province: provinceKey, unit: option.unit })
                }
              />
            ))}
          </div>
        </section>
      )}
      <section className="province-section">
        <h3>{t(UI_TEXT.provinceArmiesHere)}</h3>
        {armies.length === 0 ? (
          <p className="muted">{t(UI_TEXT.provinceNoArmies)}</p>
        ) : (
          <ul className="military-list">
            {armies.map((a) => (
              <li key={a.id}>
                <GameButton
                  label={`${a.title} · ${a.soldiersText}`}
                  tooltip={a.title}
                  testId={`province-army-${a.id}`}
                  onPress={() => onSelectArmy(a.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** The Province section and Produces per month, each under a small heading. */
function ProvinceSections({
  economy,
  provinceKey,
  onCommand,
  onConfirm,
}: {
  economy: ProvinceEconomyView
  provinceKey: string
  onCommand: (command: Command) => void
  onConfirm: (question: string, command: Command) => void
}) {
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
        {economy.stability && (
          <p data-testid="province-stability">
            {t(UI_TEXT.stabilityName)}{' '}
            <Tooltip content={<BreakdownView breakdown={economy.stability.breakdown} />}>
              <span className="number">{economy.stability.text}</span>
            </Tooltip>
          </p>
        )}
        {economy.stability?.risk && <p data-testid="province-risk">{economy.stability.risk}</p>}
        {economy.revolt && (
          <p className="revolt" data-testid="province-revolt">
            {economy.revolt}
          </p>
        )}
        {economy.meters.map((line) => (
          <p key={line} data-testid="province-meter">
            {line}
          </p>
        ))}
        {economy.luxury && (
          <p data-testid="province-luxury">
            {economy.luxury.text} <WikiLink article="luxuries" />
            <br />
            <span className="muted">{economy.luxury.guild}</span>
          </p>
        )}
        {economy.core && (
          <p data-testid="province-core" title={economy.core.penalties.join('\n')}>
            {economy.core.text} <WikiLink article="cores" />
          </p>
        )}
        {economy.core && (economy.core.integrate || economy.core.progress) && (
          <p data-testid="province-integration">
            {economy.core.progress && <span>{economy.core.progress} </span>}
            {economy.core.paused && <span className="occupied">{economy.core.paused} </span>}
            {economy.core.integrate && (
              <GameButton
                label={economy.core.integrate.label}
                tooltip={economy.core.integrate.refusal ?? economy.core.integrate.label}
                disabled={economy.core.integrate.refusal !== null}
                testId="province-integrate"
                onPress={() => onCommand({ type: 'integrateProvince', province: provinceKey })}
              />
            )}
            {economy.core.cancel && (
              <GameButton
                label={t(UI_TEXT.integrationCancel)}
                tooltip={economy.core.cancel.confirm}
                testId="province-cancel-integration"
                onPress={() =>
                  onConfirm(economy.core!.cancel!.confirm, {
                    type: 'cancelIntegration',
                    province: provinceKey,
                  })
                }
              />
            )}
          </p>
        )}
        {economy.occupied && (
          <p className="occupied" data-testid="province-occupied">
            {economy.occupied}
          </p>
        )}
        {economy.siege && (
          <p data-testid="province-siege">
            {economy.siege} <WikiLink article="sieges" />
          </p>
        )}
        {economy.siegeResearch.length > 0 && (
          <p className="muted" data-testid="province-siege-research">
            {economy.siegeResearch.join(t(UI_TEXT.listSeparator))}
          </p>
        )}
        <div className="infrastructure-row">
          <p data-testid="province-infrastructure">
            {t(UI_TEXT.provinceInfrastructure)} {economy.infrastructure}
          </p>
          {economy.raise && (
            <GameButton
              label={t(UI_TEXT.raiseButton)}
              tooltip={raiseTooltip(economy.raise, t)}
              disabled={economy.raise.refusal !== null}
              testId="raise"
              onPress={() => onCommand({ type: 'raiseInfrastructure', province: provinceKey })}
            />
          )}
        </div>
      </section>
      <section className="province-section">
        <h3>{t(UI_TEXT.provinceSectionClasses)}</h3>
        {economy.classes.map((c) => (
          <p key={c.id} data-testid={`province-class-${c.id}`}>
            {t(UI_TEXT.provinceClassLine, {
              name: c.name,
              people: c.people,
              share: c.populationShare,
              taxShare: c.taxShare,
            })}
            {c.mood && t(UI_TEXT.provinceClassMood, { parts: moodParts(c.mood, t) })}
          </p>
        ))}
        {economy.classes.some((c) => c.mood) && (
          <p data-testid="province-needs">
            {t(UI_TEXT.provinceNeeds, {
              goods: String(economy.needs.goods),
              luxuries: String(economy.needs.luxuries),
            })}
          </p>
        )}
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
    </>
  )
}

/** The buildings in their slots with Demolish, the construction, and (in the player's provinces) Build. */
function BuildingSections({
  economy,
  provinceKey,
  onCommand,
  onConfirm,
}: {
  economy: ProvinceEconomyView
  provinceKey: string
  onCommand: (command: Command) => void
  onConfirm: (question: string, command: Command) => void
}) {
  const { t } = useText()
  return (
    <>
      <section className="province-section">
        <h3>{economy.buildings.slotsText}</h3>
        <ul className="building-list">
          {economy.buildings.names.map((name, i) => (
            <li key={`${i}-${name}`}>
              <span className="building-label">
                {name}
                {economy.buildings.staffing[i] && (
                  <>
                    {' '}
                    <span className="muted">{economy.buildings.staffing[i]}</span>
                  </>
                )}
              </span>
              {economy.buildings.demolish[i] && (
                <>
                  {' '}
                  <GameButton
                    label={t(UI_TEXT.demolishButton)}
                    tooltip={economy.buildings.demolish[i].unavailable ?? t(UI_TEXT.demolishButton)}
                    disabled={economy.buildings.demolish[i].unavailable !== null}
                    testId={`demolish-${i}`}
                    onPress={() =>
                      onConfirm(
                        economy.buildings.demolish[i]!.confirm,
                        economy.buildings.demolish[i]!.command,
                      )
                    }
                  />
                </>
              )}
            </li>
          ))}
        </ul>
        {economy.construction && (
          <div className="construction" data-testid="construction">
            <p>
              {t(UI_TEXT.provinceConstructing, {
                name: economy.construction.name,
                days: economy.construction.daysLeftText,
              })}
            </p>
            <div
              className="progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.floor(economy.construction.progress * 100)}
            >
              <div
                className="progress-fill"
                style={{ width: `${economy.construction.progress * 100}%` }}
              />
            </div>
          </div>
        )}
      </section>
      {economy.build && (
        <section className="province-section">
          <h3>{t(UI_TEXT.provinceSectionBuild)}</h3>
          <ul className="build-list">
            {economy.build.map((option) => (
              <li
                key={option.building}
                data-testid={`build-${option.building}`}
                className={
                  option.unavailable === null ? 'build-option' : 'build-option unavailable'
                }
              >
                <span className="build-name">{option.name}</span>
                <span className="build-cost">{option.unavailable ?? option.costText}</span>
                {option.unavailable === null && (
                  <GameButton
                    label={t(UI_TEXT.buildButton)}
                    tooltip={option.refusal ?? option.costText}
                    disabled={option.refusal !== null}
                    testId={`build-button-${option.building}`}
                    onPress={() =>
                      onCommand({ type: 'build', province: provinceKey, building: option.building })
                    }
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/** Raise has no cost beside it, so a refusal keeps the cost in its tooltip: what to save for. */
function raiseTooltip(
  raise: NonNullable<ProvinceEconomyView['raise']>,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (raise.refusal === null) return raise.costText ?? ''
  if (raise.costText === null) return raise.refusal
  return t(UI_TEXT.buildRefusedCost, { reason: raise.refusal, cost: raise.costText })
}

/** "60% happy, 40% content": a class's mood, its parts at 0% left out. */
function moodParts(
  mood: { happy: number; content: number; unhappy: number },
  t: ReturnType<typeof useText>['t'],
): string {
  const parts: string[] = []
  if (mood.happy > 0) parts.push(t(UI_TEXT.provinceMoodHappy, { share: String(mood.happy) }))
  if (mood.content > 0) parts.push(t(UI_TEXT.provinceMoodContent, { share: String(mood.content) }))
  if (mood.unhappy > 0) parts.push(t(UI_TEXT.provinceMoodUnhappy, { share: String(mood.unhappy) }))
  return parts.join(t(UI_TEXT.listSeparator))
}
