import { useMemo, useState, type ComponentType } from 'react'
import type { GameContent } from '../data/content/load-content'
import { newGame, toNumber, type GameState } from '../sim'
import type { MapViewProps } from './MapView'
import { useText } from './content-context'
import { aiAtStart, e2eRules } from './e2e-hook'
import { factionSelectView, playableCountries } from './faction-select-view'
import { GameButton } from './GameButton'
import { NO_COVER } from './map-cover'
import { starsKey, UI_TEXT } from './text-keys'

interface FactionSelectProps {
  content: GameContent
  MapComponent: ComponentType<MapViewProps>
  /** Starts the game: the chosen country at the chosen difficulty, in the world the screen showed. */
  onPlay: (start: GameState) => void
  onBack: () => void
}

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!
const none = () => {}
// What the other map modes read: faction select has none of it.
const NO_SHADES = new Map<number, never>()
const NO_RELATIONS = new Map<string, number>()
const NO_OCCUPIED = new Map<number, string>()
const NO_TRADE = { lines: [], domestic: new Set<number>() }

/**
 * Faction select: the real map, with the countries that can't be played greyed, and the chosen country's
 * summary, the difficulty levels and Play beside it. The seed is rolled when the screen opens, so the rulers
 * it shows are the ones Play starts with.
 */
export function FactionSelect({ content, MapComponent, onPlay, onBack }: FactionSelectProps) {
  const text = useText()
  const { t } = text
  const { map } = content
  const rules = useMemo(() => e2eRules(content.rules), [content])
  const [seed] = useState(randomSeed)
  const ai = aiAtStart()
  const preview = useMemo(() => newGame(rules, seed, null, { ai }), [rules, seed, ai])
  const playable = useMemo(() => playableCountries(map.countries), [map])
  const [chosen, setChosen] = useState(content.defaultCountry)
  const [difficulty, setDifficulty] = useState(rules.difficulty.default)
  const summary = useMemo(
    () => factionSelectView(preview, rules, text, chosen, map.countries),
    [preview, rules, text, chosen, map],
  )

  const owners = useMemo(
    () => new Map(map.provinces.map((p) => [p.id, preview.provinces[p.key]?.owner ?? null])),
    [map, preview],
  )
  const picked = useMemo(
    () => new Set([...owners].filter(([, owner]) => owner === chosen).map(([id]) => id)),
    [owners, chosen],
  )
  const relations = useMemo(() => ({ values: NO_RELATIONS, player: chosen }), [chosen])
  const dominance = useMemo(() => ({ values: NO_SHADES, player: chosen }), [chosen])
  const choose = (provinceId: number | null) => {
    const owner = provinceId === null ? null : (owners.get(provinceId) ?? null)
    if (owner !== null && playable.has(owner)) setChosen(owner)
  }

  return (
    <div className="faction-select">
      <div className="faction-select-map">
        <MapComponent
          map={map}
          mapMode="factionSelect"
          stability={NO_SHADES}
          relations={relations}
          dominance={dominance}
          legitimacy={NO_SHADES}
          owners={owners}
          occupied={NO_OCCUPIED}
          trade={NO_TRADE}
          selectedProvinceId={null}
          picked={picked}
          peace={null}
          highlightProvinceId={null}
          inputBlocked={false}
          cover={NO_COVER}
          focus={null}
          onAction={none}
          counters={[]}
          path={null}
          onProvinceClick={choose}
          onArmyClick={none}
          onBattleClick={none}
          onFleetClick={none}
          onNavalBattleClick={none}
          onRightClick={none}
          onCounterHover={none}
          onZoneHover={none}
        />
      </div>
      <div className="panel faction-summary" data-testid="faction-summary">
        <h2>{summary.name}</h2>
        <p>
          {summary.ruler === null
            ? t(UI_TEXT.selectNoRuler)
            : t(UI_TEXT.selectRuler, { name: summary.ruler.name, age: String(summary.ruler.age) })}
        </p>
        {summary.ruler !== null && (
          <p>
            {t(UI_TEXT.selectTraits, {
              traits: summary.ruler.traits.join(t(UI_TEXT.listSeparator)),
            })}
          </p>
        )}
        {summary.meter !== null && <p>{t(UI_TEXT.selectMeter, { meter: summary.meter })}</p>}
        {summary.stars !== null && (
          <p>{t(UI_TEXT.selectStars, { stars: t(starsKey(summary.stars)) })}</p>
        )}
        <ul className="start-reasons">
          {summary.harder.map((reason) => (
            <li key={reason} className="harder">
              {t(UI_TEXT.selectHarder, { reason })}
            </li>
          ))}
          {summary.easier.map((reason) => (
            <li key={reason} className="easier">
              {t(UI_TEXT.selectEasier, { reason })}
            </li>
          ))}
        </ul>
        {summary.goal !== null && <p>{t(UI_TEXT.selectGoal, { goal: summary.goal })}</p>}
        <h3>{t(UI_TEXT.selectDifficulty)}</h3>
        <div className="difficulty-row">
          {rules.difficulty.levels.map((level) => {
            const name = t(`difficulty.${level.id}.name`)
            const change = Math.round(toNumber(level.production) * 100)
            return (
              <GameButton
                key={level.id}
                label={name}
                tooltip={t(UI_TEXT.selectProduction, {
                  level: name,
                  change: change > 0 ? `+${change}` : String(change),
                })}
                pressed={level.id === difficulty}
                onPress={() => setDifficulty(level.id)}
              />
            )
          })}
        </div>
        <div className="faction-select-buttons">
          <GameButton
            label={t(UI_TEXT.selectBack)}
            tooltip={t(UI_TEXT.selectBack)}
            onPress={onBack}
          />
          <GameButton
            label={t(UI_TEXT.selectPlay)}
            tooltip={t(UI_TEXT.selectPlay)}
            onPress={() => onPlay(newGame(rules, seed, chosen, { ai, difficulty }))}
          />
        </div>
      </div>
    </div>
  )
}
