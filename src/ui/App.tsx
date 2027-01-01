import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ComponentType,
} from 'react'
import type { GameSavesApi } from '../app/save-api'
import type { GameWindowApi } from '../app/window-api'
import type { GameMap } from '../data/content/game-map'
import type { GameContent } from '../data/content/load-content'
import type { ActionId } from '../data/key-bindings'
import { widestGameDate } from '../data/localization'
import {
  daysToArrive,
  daysToSail,
  campaignHeld,
  owedPeace,
  capitalOf,
  cedeProvince,
  dominanceOf,
  fireEvent,
  hasRegionalMeter,
  relationOf,
  toNumber,
  wholePoints,
  type GameState,
  warById,
  sideIn,
  takeable,
  type Command,
} from '../sim'
import type { MapCounter } from '../render/map-renderer'
import { countryColorMap } from '../render/map-modes'
import { MILITARY_DAYS, UI_TEXT } from './text-keys'
import { ArmyPanel } from './ArmyPanel'
import { FleetPanel } from './FleetPanel'
import { NavalBattlePanel } from './NavalBattlePanel'
import { NavyPanel } from './NavyPanel'
import {
  fleetCounterViews,
  fleetTooltip,
  zoneTooltip,
  fleetView,
  navalBattleView,
  navyRefusalText,
} from './fleet-view'
import { militaryPortView, navyPanelView, shipyardView } from './navy-view'
import { colonyView } from './colony-view'
import { BattlePanel } from './BattlePanel'
import { battleTooltip, battleView } from './battle-view'
import { MilitaryPanel } from './MilitaryPanel'
import {
  armyView,
  counterTooltip,
  counterViews,
  militaryPanelView,
  militaryRefusalText,
  armyOrder,
  provinceArmies,
  recruitOptions,
} from './military-view'
import { buildLibrary } from '../wiki/library'
import { createWiki } from '../wiki/search'
import { BottomBar } from './BottomBar'
import { countryClassesView, nonCoresView, provinceEconomyView, topBarView } from './economy-view'
import { ContentProvider } from './content-context'
import { usePlayerSettings } from './settings-context'
import { DecisionsPanel } from './DecisionsPanel'
import { FactionPanel } from './FactionPanel'
import { countryName } from './country-name'
import { factionView, legitimacyShades, meterPlaceholder, topBarMeter } from './faction-view'
import { ResearchPanel } from './ResearchPanel'
import { worldLogView } from './world-log-view'
import { WorldLogPanel } from './WorldLogPanel'
import { DiplomacyPanel } from './DiplomacyPanel'
import { diplomacyStat, diplomacyView, relationShades, relationSignature } from './diplomacy-view'
import { decisionsView } from './decisions-view'
import { researchPanelView, researchStat } from './research-view'
import {
  e2eRules,
  inRevolt,
  installE2EGameHook,
  withoutLand,
  atYearEnd,
  integrableNow,
  integrationDue,
  routeZonesTo,
  withBuilding,
  withResearchPool,
  withProjectFinished,
  withWarOn,
  withBattlePoints,
  withClaimOn,
  withRelationTo,
  withShipsDue,
  withSiteDue,
  withBrokenAway,
  withAi,
  withAllianceTo,
  withDeclared,
  withPirates,
  withoutOthersIn,
  withProposal,
  withStock,
} from './e2e-hook'
import { EventPopup } from './EventPopup'
import { NewsStack } from './NewsCards'
import { ongoingView } from './ongoing-view'
import { eventPopupView, textProvinceName } from './event-view'
import { GameButton } from './GameButton'
import { ConfirmDialog } from './ConfirmDialog'
import { DayErrorDialog } from './DayErrorDialog'
import { EconomyPanel } from './EconomyPanel'
import { GameMenu } from './GameMenu'
import { YearEndDialog } from './YearEndDialog'
import { PeaceDialog } from './PeaceDialog'
import { WarPointsBox } from './WarPointsBox'
import { warBoxView } from './war-view'
import { useMapCover } from './map-cover'
import { LuxuryLegend } from './LuxuryLegend'
import { MapView, type MapPath, type MapTrade, type MapViewProps } from './MapView'
import { ProvincePanel } from './ProvincePanel'
import { advisorsView } from './advisors-view'
import { GovernmentPanel } from './GovernmentPanel'
import { chronicleView, familyView } from './family-view'
import { SidePanel } from './SidePanel'
import {
  governmentView,
  stabilityShades,
  stabilitySignature,
  stabilityView,
} from './stability-view'
import { TopBar } from './TopBar'
import { TradePanel } from './TradePanel'
import { tradeLinePoints, tradeLines, tradeView } from './trade-view'
import { createInitialUiState, uiReducer } from './ui-state'
import { currentStamp } from './build-info'
import { LoadScreen } from './LoadScreen'
import { SaveDialog } from './SaveDialog'
import { SettingsScreen } from './SettingsScreen'
import { useSaving } from './use-saving'
import { defaultSaveName } from './save-list-view'
import { animationFrames, useGameClock, usePageVisible, type FrameSource } from './use-game-clock'
import { WikiLinksProvider, type WikiLinks } from './wiki-link'
import { WikiPanel } from './wiki/WikiPanel'

export interface AppProps {
  /** Window commands from the preload. */
  windowApi: GameWindowApi
  /** The loaded content pack: the map, rules, text and wiki. */
  content: GameContent
  /** The map component; tests swap in a stub, since PixiJS needs a real browser. */
  MapComponent?: ComponentType<MapViewProps>
  /** The new game's dice seed. Defaults to a random one; tests pass a fixed seed. */
  seed?: number
  /** What drives the clock. Defaults to the browser's animation frames; tests drive it by hand. */
  frames?: FrameSource
  /**
   * The game to play, as the title screen started it; it plays its player's country. Without one (tests), a
   * new game of the default country.
   */
  startGame?: GameState
  /** Leaves the game for the title screen. */
  onExitToTitle?: () => void
  /** The campaign ended, by the player's choice or because the realm fell (`fallen`): the summary follows. */
  onCampaignEnd?: (game: GameState, fallen: boolean) => void
  /** The saves folder, through the main process. */
  saves: GameSavesApi
  /** A save was loaded from the game menu: play it instead. */
  onLoad: (game: GameState) => void
}

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!

/** How long a refused move's notice stays above the bottom bar, in real milliseconds. */
const NOTICE_MS = 3000

/** The main screen: top bar, map with its panels, bottom bar, and the game menu over everything. */
export function App({
  windowApi,
  content,
  MapComponent = MapView,
  seed,
  frames = animationFrames,
  startGame,
  onExitToTitle,
  onCampaignEnd,
  saves,
  onLoad,
}: AppProps) {
  const { map } = content
  const { settings, keys } = usePlayerSettings()
  const [state, dispatch] = useReducer(uiReducer, content.wiki.start, createInitialUiState)
  const wiki = useMemo(
    () => createWiki(buildLibrary(content.wiki.sources, content.wiki.topics), keys, content),
    [content, keys],
  )
  const [gameSeed] = useState(() => seed ?? randomSeed())
  const pageVisible = usePageVisible()
  const startPlayer = startGame?.player ?? content.defaultCountry
  // Time passes only while the player can see and act: unpaused, no game menu, window not hidden. An event
  // waiting for an answer holds it too; the clock itself stops on the day one arrives.
  // e2e builds roll no events of their own; their tests fire them through the hook.
  const clockRules = useMemo(() => e2eRules(content.rules), [content])
  // A command that asks first (cancelling an integration, demolishing): the question and the command, while
  // asked. The question holds the clock and the screen behind it, as the menu does; Esc answers "keep".
  const [confirming, setConfirming] = useState<{ question: string; command: Command } | null>(null)
  const confirmingRef = useRef(confirming)
  confirmingRef.current = confirming
  const { date, game, apply, transform, failure, dismissFailure } = useGameClock({
    rules: clockRules,
    speeds: content.speeds,
    text: content.text,
    seed: gameSeed,
    player: startPlayer,
    start: startGame,
    running: !state.paused && !state.menuOpen && confirming === null && pageVisible,
    speed: state.speed,
    frames,
  })
  const failureRef = useRef(failure)
  failureRef.current = failure
  const player = game.player ?? startPlayer
  // An enemy that capitulated waits for the player's terms: the peace dialog stays open and the clock held.
  const owed = owedPeace(game)
  const held =
    (game.countries[player]?.pending.length ?? 0) > 0 || campaignHeld(game) || owed !== null
  const heldRef = useRef(held)
  heldRef.current = held
  const owedRef = useRef(owed)
  owedRef.current = owed
  const peaceWar = owed?.id ?? state.peaceWar
  // A capitulated enemy's dialog opens by itself: the UI state follows it, so its ticks start empty.
  useEffect(() => {
    if (owed !== null && state.peaceWar !== owed.id) dispatch({ type: 'openPeace', war: owed.id })
  }, [owed, state.peaceWar])
  const countryColors = useMemo(() => countryColorMap(content.map.countries), [content.map])
  const warBox = warBoxView(game, content.rules, countryColors, player, content.text)
  // e2e builds only: a test fires an event for the player on demand.
  useEffect(
    () =>
      installE2EGameHook({
        fireEvent: (event, province) =>
          transform((s) => fireEvent(s, content.rules, player, event, province)),
        // The base game's peasant unrest names the revolt's stability modifier.
        revolt: (province) =>
          transform((s) => inRevolt(s, content.rules, province, 'peasant_unrest')),
        relation: (country, points) => transform((s) => withRelationTo(s, player, country, points)),
        claim: (country) => transform((s) => withClaimOn(s, content.rules, player, country)),
        battlePoints: (points) => transform((s) => withBattlePoints(s, points)),
        finishShips: () => transform((s) => withShipsDue(s, player)),
        stock: (stock, amount) => transform((s) => withStock(s, player, stock, amount)),
        researchPool: (amount) => transform((s) => withResearchPool(s, player, amount)),
        finishResearch: (project) =>
          transform((s) => withProjectFinished(s, content.rules, player, project)),
        building: (province, building, staffed) =>
          transform((s) =>
            withBuilding(s, province, building, staffed ? content.rules : undefined),
          ),
        pirates: (zone, ships) => transform((s) => withPirates(s, content.rules, zone, ships)),
        clearZone: (zone) => transform((s) => withoutOthersIn(s, zone, player)),
        routeZones: (partner) => routeZonesTo(gameRef.current, content.rules, player, partner),
        war: (country) => transform((s) => withWarOn(s, content.rules, player, country)),
        finishSite: (province, response) =>
          transform((s) => withSiteDue(s, content.rules, player, province, response)),
        setAi: (on) => transform((s) => withAi(s, on)),
        alliance: (country) => transform((s) => withAllianceTo(s, content.rules, player, country)),
        declare: (attacker, target) =>
          transform((s) => withDeclared(s, content.rules, attacker, target)),
        propose: (from, treaty) =>
          transform((s) => withProposal(s, content.rules, player, from, treaty)),
        fall: () => transform((s) => withoutLand(s, content.rules, player)),
        yearEnd: () => transform((s) => atYearEnd(s, content.rules)),
        cede: (province) => transform((s) => cedeProvince(s, content.rules, province, player)),
        breakAway: (province) => transform((s) => withBrokenAway(s, content.rules, province)),
        integrableNow: (province) => transform((s) => integrableNow(s, province)),
        finishIntegration: (province) =>
          transform((s) => integrationDue(s, content.rules, province)),
      }),
    [transform, content, player],
  )
  const stats = useMemo(
    () => topBarView(game, content.rules, player, content.text),
    [game, content],
  )
  const stability = useMemo(
    () => stabilityView(game, content.rules, player, content.text),
    [game, content],
  )
  // The map's stability shades change only on a 1st or when a building stands: keyed on what they read.
  const provinceIds = useMemo(() => new Map(map.provinces.map((p) => [p.key, p.id])), [map])
  // The open peace dialog's takeable provinces, by key, or null with none open: the map outlines them, fills
  // the ticked ones in the player's color, and a click on one ticks it.
  const peaceOpen = peaceWar === null ? undefined : warById(game, peaceWar)
  const peaceSide = peaceOpen ? sideIn(peaceOpen, player) : null
  const peaceKeys = useMemo(
    () => (peaceOpen && peaceSide ? takeable(game, content.rules, peaceOpen, peaceSide) : null),
    [game, content, peaceOpen, peaceSide],
  )
  const peaceRef = useRef(peaceKeys)
  peaceRef.current = peaceKeys
  const peaceColor = countryColors.get(player) ?? 0xffffff
  const peaceOnMap = useMemo(() => {
    if (peaceKeys === null) return null
    const ids = (keys: readonly string[]) => new Set(keys.flatMap((k) => provinceIds.get(k) ?? []))
    const filled = state.peaceTicked.filter((k) => peaceKeys.includes(k))
    return { outlined: ids(peaceKeys), filled: ids(filled), color: peaceColor }
  }, [peaceKeys, state.peaceTicked, provinceIds, peaceColor])
  // The peace dialog's row under the pointer, lit on the map.
  const [peaceHover, setPeaceHover] = useState<number | null>(null)
  useEffect(() => {
    if (peaceWar === null) setPeaceHover(null)
  }, [peaceWar])
  const shadesKey = stabilitySignature(game)
  const gameRef = useRef(game)
  gameRef.current = game
  // Home centres on the player's own capital, as the game starts.
  const [home] = useState(() => {
    const capital = capitalOf(game, player)
    return map.provinces.find((p) => p.key === capital)?.id
  })
  // The realm fell at a day's end: the campaign is over, and the summary follows.
  const endRef = useRef(onCampaignEnd)
  endRef.current = onCampaignEnd
  const fallen = game.campaign.fallen
  useEffect(() => {
    if (fallen) endRef.current?.(gameRef.current, true)
  }, [fallen])
  const asking = game.campaign.yearEnd === 'asking' && !fallen
  // The year 500 pauses the game: after Keep playing it waits for the player to resume.
  useEffect(() => {
    if (asking) dispatch({ type: 'pause' })
  }, [asking])
  const shades = useMemo(
    () => stabilityShades(gameRef.current, content.rules, provinceIds),
    // The signature stands for the game here.
    [shadesKey, content, provinceIds],
  )
  const diplomacy = useMemo(
    () => diplomacyStat(game, content.rules, player, content.text),
    [game, content, player],
  )
  const research = useMemo(
    () => researchStat(game, content.rules, player, content.text),
    [game, content, player],
  )
  const faction = useMemo(
    () => topBarMeter(game, content.rules, player, content.text),
    [game, content, player],
  )
  // The relationship shades change only when a whole point does: keyed on that.
  const relationsKey = relationSignature(game, content.rules, player)
  const relations = useMemo(
    () => ({ values: relationShades(gameRef.current, content.rules, player), player }),
    // The signature stands for the game here.
    [relationsKey, content, player],
  )
  // The dominance shades change only when a zone's whole points do: keyed on those.
  const seaIds = useMemo(
    () => map.provinces.filter((p) => p.kind === 'sea').map((p) => [p.id, p.key] as const),
    [map],
  )
  const dominancePoints = seaIds.map(([, key]) =>
    game.player === null ? 0 : Math.round(toNumber(dominanceOf(game, game.player, key))),
  )
  const dominanceKey = dominancePoints.join(',')
  const dominance = useMemo(
    () => ({
      values: new Map(seaIds.map(([id], i) => [id, dominancePoints[i]!] as const)),
      player,
    }),
    // The key stands for the points here.
    [dominanceKey, seaIds, player],
  )
  // Owners and occupiers change only at a peace, a breakaway or a siege's end: keyed on them.
  const ownersKey = ownerSignature(game, map)
  const owners = useMemo(
    () =>
      new Map(map.provinces.map((p) => [p.id, gameRef.current.provinces[p.key]?.owner ?? null])),
    // The signature stands for the game here.
    [ownersKey, map],
  )
  // The legitimacy shades change only when the player's meters or the owners do.
  const playerFaction = game.factions[player]
  const legitimacy = useMemo(
    () => legitimacyShades(gameRef.current, content.rules, player, provinceIds),
    // The faction and the owners' signature stand for the game here.
    [playerFaction, ownersKey, content, player, provinceIds],
  )
  const occupied = useMemo(
    () =>
      new Map(
        map.provinces.flatMap((p) => {
          const occupier = gameRef.current.provinces[p.key]?.occupier ?? null
          return occupier === null ? [] : [[p.id, occupier] as const]
        }),
      ),
    // The signature stands for the game here.
    [ownersKey, map],
  )
  // The map's trade lines change only when a route opens, closes, stops or is blocked: keyed on those.
  const tradeKey = JSON.stringify(tradeLines(game, content.rules, player))
  const trade = useMemo((): MapTrade => {
    const lines = tradeLines(gameRef.current, content.rules, player)
    const centre = (key: string) => {
      const at = map.provinces.find((p) => p.key === key)?.center
      return at ? { x: at[0], y: at[1] } : null
    }
    return {
      // A sea route runs port to port through its zones; one overland, capital to capital.
      lines: lines.routes.flatMap((r) => {
        const points = tradeLinePoints(gameRef.current, player, r, centre)
        return points.length > 1 ? [{ points, active: r.active }] : []
      }),
      domestic: new Set(lines.domestic.flatMap((key) => provinceIds.get(key) ?? [])),
    }
    // The key stands for the game here.
  }, [tradeKey, content, map, player, provinceIds])
  const openDiplomacyOn = useCallback(
    (country: string) => dispatch({ type: 'diplomacyOpen', country }),
    [],
  )
  const wikiLinks = useMemo<WikiLinks>(
    () => ({
      title: (articleId) => wiki.library.articles.get(articleId)?.title ?? articleId,
      open: (articleId) => dispatch({ type: 'wikiOpen', articleId }),
    }),
    [wiki],
  )
  const stateRef = useRef(state)
  stateRef.current = state
  const mapAreaRef = useRef<HTMLElement>(null)
  const mapCover = useMapCover(mapAreaRef)

  // Only a faction with a regional meter (Aidmir) has a Legitimacy map mode: its button and F7.
  const regionalMeter = hasRegionalMeter(content.rules, player)
  // The one entry point for actions, from the keyboard and from every button alike.
  const handleAction = useCallback(
    (action: ActionId) => {
      if (confirmingRef.current !== null) {
        if (action === 'menu.escape') setConfirming(null)
        return
      }
      // The error that stopped the clock lets nothing behind it act, but Esc opens the game menu to save.
      if (failureRef.current !== null && !stateRef.current.menuOpen && action !== 'menu.escape')
        return
      if (action === 'mapMode.legitimacy' && !regionalMeter) return
      if (action === 'window.fullscreen' && !stateRef.current.menuOpen) windowApi.toggleFullscreen()
      // While an event waits the clock is held, and Space does nothing: only an answer starts it.
      if (action === 'speed.pause' && heldRef.current) return
      // Owed terms can't be put off: Esc neither closes the peace dialog nor opens the menu.
      if (action === 'menu.escape' && owedRef.current !== null) return
      // Ctrl+S: the quick save, with no question.
      if (action === 'game.quickSave') {
        if (!stateRef.current.menuOpen) {
          void saveRef.current('quick', defaultSaveName(gameRef.current, content))
        }
        return
      }
      dispatch({ type: 'action', action })
    },
    [windowApi, content, regionalMeter],
  )
  // A refused order with no button to grey: its reason shows above the bottom bar for a few seconds.
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (noticeTimer.current !== null) clearTimeout(noticeTimer.current)
    },
    [],
  )
  const showNotice = useCallback((text: string) => {
    setNotice(text)
    if (noticeTimer.current !== null) clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS)
  }, [])
  // While the peace dialog is open, a click on a province it can take ticks it, and selects nothing. While
  // picking zones, a click on a sea zone picks it (a raid or landing support starts at once) and selects nothing.
  const handleProvinceClick = useCallback(
    (provinceId: number | null) => {
      if (peaceRef.current !== null) {
        const key = map.provinces.find((p) => p.id === provinceId)?.key
        if (key !== undefined && peaceRef.current.includes(key)) {
          dispatch({ type: 'peaceToggle', province: key })
        }
        return
      }
      const picking = stateRef.current.picking
      if (!picking) return dispatch({ type: 'select', provinceId })
      const zone = map.provinces.find((p) => p.id === provinceId && p.kind === 'sea')
      if (!zone) return
      if (picking.kind !== 'patrol') {
        const type = picking.kind === 'raid' ? 'startRaid' : 'startSupport'
        const result = apply(player, { type, fleet: picking.fleet, zone: zone.key })
        if (!result.ok) return showNotice(navyRefusalText(content.text, result.refusal))
      }
      dispatch({ type: 'pickZone', zone: zone.key })
    },
    [apply, content, map, player, showNotice],
  )
  const finishPicking = useCallback(() => {
    const picking = stateRef.current.picking
    if (!picking) return
    const result = apply(player, {
      type: 'startPatrol',
      fleet: picking.fleet,
      zones: [...picking.zones],
    })
    if (!result.ok) return showNotice(navyRefusalText(content.text, result.refusal))
    dispatch({ type: 'pickEnd' })
  }, [apply, content, player, showNotice])

  // Saving: the game as it stands, stamped with this build.
  const stamp = useMemo(() => currentStamp(content), [content])
  const { save } = useSaving({
    saves,
    content,
    game,
    gameRef,
    showNotice,
    autosave: settings.autosave,
  })
  const saveFromMenu = useCallback(
    async (name: string) => {
      const ok = await save('manual', name)
      // Back to the game, which says so; unless the player has already left the Save dialog.
      const { menuOpen, menuScreen } = stateRef.current
      if (ok && menuOpen && menuScreen === 'save') {
        dispatch({ type: 'menuScreen', screen: 'main' })
        dispatch({ type: 'action', action: 'menu.escape' })
      }
      return ok
    },
    [save],
  )
  const saveRef = useRef(save)
  saveRef.current = save
  const backToMenu = useCallback(() => dispatch({ type: 'menuScreen', screen: 'main' }), [])

  const provinceName = useCallback(
    (key: string) => map.provinces.find((p) => p.key === key)?.name ?? key,
    [map],
  )
  const selectProvinceByKey = useCallback(
    (key: string) => {
      const province = map.provinces.find((p) => p.key === key)
      if (province) dispatch({ type: 'select', provinceId: province.id })
    },
    [map],
  )
  // A headline card's province: selected, and the map slides to it.
  const [focus, setFocus] = useState<{ provinceId: number; seq: number } | null>(null)
  const showProvince = useCallback(
    (key: string) => {
      const province = map.provinces.find((p) => p.key === key)
      if (!province) return
      dispatch({ type: 'select', provinceId: province.id })
      setFocus((f) => ({ provinceId: province.id, seq: (f?.seq ?? 0) + 1 }))
    },
    [map],
  )
  // Armies on the map: each counter at its province's centre (an army on a province this map lacks has none).
  const centres = useMemo(
    () => new Map(map.provinces.map((p) => [p.key, { x: p.center[0], y: p.center[1] }])),
    [map],
  )
  const armies = game.military.armies
  const battles = game.military.battles
  const fleets = game.navy.fleets
  const navalBattles = game.navy.battles
  const counters = useMemo(
    () => [
      ...counterViews(gameRef.current, content.rules, content.text, {
        army: state.selectedArmy,
        battle: state.selectedBattle,
      }).flatMap((c): MapCounter[] => {
        const at = centres.get(c.province)
        return at ? [{ ...c, at }] : []
      }),
      // Fleets at sea on their zone's centre; docked ones on their port's, beside its armies.
      ...fleetCounterViews(gameRef.current, content.rules, content.text, {
        fleet: state.selectedFleet,
        navalBattle: state.selectedNavalBattle,
      }).flatMap((c): MapCounter[] => {
        const at = centres.get(c.place)
        if (!at) return []
        if (c.kind === 'navalBattle') return [{ kind: c.kind, id: c.id, selected: c.selected, at }]
        return [
          {
            kind: c.kind,
            id: c.id,
            country: c.country,
            shipsText: c.shipsText,
            hull: c.hull,
            selected: c.selected,
            at,
          },
        ]
      }),
    ],
    // The armies, fleets and battles stand for the game here: counters read nothing else.
    [
      armies,
      battles,
      fleets,
      navalBattles,
      content,
      centres,
      state.selectedArmy,
      state.selectedBattle,
      state.selectedFleet,
      state.selectedNavalBattle,
    ],
  )
  const selectedArmy = state.selectedArmy === null ? null : (armies[state.selectedArmy] ?? null)
  const selectedFleet = state.selectedFleet === null ? null : (fleets[state.selectedFleet] ?? null)
  const path = useMemo((): MapPath | null => {
    if (selectedFleet && selectedFleet.country === player && selectedFleet.path.length > 0) {
      const points = [selectedFleet.place, ...selectedFleet.path].flatMap(
        (key) => centres.get(key) ?? [],
      )
      const days = daysToSail(content.rules, selectedFleet)
      return { points, daysText: content.text.plural(MILITARY_DAYS, days) }
    }
    if (!selectedArmy || selectedArmy.country !== player || selectedArmy.path.length === 0) {
      return null
    }
    const points = [selectedArmy.province, ...selectedArmy.path].flatMap(
      (key) => centres.get(key) ?? [],
    )
    const days = daysToArrive(gameRef.current, content.rules, selectedArmy)
    return { points, daysText: content.text.plural(MILITARY_DAYS, days) }
  }, [selectedArmy, selectedFleet, centres, content, player])
  // An army that is gone (disbanded, merged away, its contract ended) closes the left panel.
  useEffect(() => {
    if (state.selectedArmy !== null && !armies[state.selectedArmy]) {
      dispatch({ type: 'selectArmy', army: null })
    }
  }, [armies, state.selectedArmy])
  // A battle that is over closes the left panel.
  useEffect(() => {
    if (state.selectedBattle !== null && !battles[state.selectedBattle]) {
      dispatch({ type: 'selectBattle', battle: null })
    }
  }, [battles, state.selectedBattle])
  // A fleet that is gone (sunk, merged away) and a naval battle that is over close the left panel.
  useEffect(() => {
    if (state.selectedFleet !== null && !fleets[state.selectedFleet]) {
      dispatch({ type: 'selectFleet', fleet: null })
    }
  }, [fleets, state.selectedFleet])
  useEffect(() => {
    if (state.selectedNavalBattle !== null && !navalBattles[state.selectedNavalBattle]) {
      dispatch({ type: 'selectNavalBattle', battle: null })
    }
  }, [navalBattles, state.selectedNavalBattle])
  const handleFleetClick = useCallback(
    (fleet: string | null) => dispatch({ type: 'selectFleet', fleet }),
    [],
  )
  const handleNavalBattleClick = useCallback(
    (battle: string | null) => dispatch({ type: 'selectNavalBattle', battle }),
    [],
  )
  const handleArmyClick = useCallback(
    (army: string | null) => dispatch({ type: 'selectArmy', army }),
    [],
  )
  const handleBattleClick = useCallback(
    (battle: string | null) => dispatch({ type: 'selectBattle', battle }),
    [],
  )
  // The map's counter clicks. While picking zones a fleet's or naval battle's counter stands for the zone it
  // is in (it covers the zone's centre), and a land counter does nothing.
  const pickUnder = useCallback(
    (place: string | undefined) => {
      const id = map.provinces.find((p) => p.key === place)?.id
      if (id !== undefined) handleProvinceClick(id)
    },
    [map, handleProvinceClick],
  )
  const mapFleetClick = useCallback(
    (fleet: string) =>
      peaceRef.current !== null
        ? undefined
        : stateRef.current.picking
          ? pickUnder(gameRef.current.navy.fleets[fleet]?.place)
          : handleFleetClick(fleet),
    [pickUnder, handleFleetClick],
  )
  const mapNavalBattleClick = useCallback(
    (battle: string) =>
      peaceRef.current !== null
        ? undefined
        : stateRef.current.picking
          ? pickUnder(gameRef.current.navy.battles[battle]?.zone)
          : handleNavalBattleClick(battle),
    [pickUnder, handleNavalBattleClick],
  )
  // While the peace dialog is open, a counter on a province that can be taken ticks it, as the province would:
  // the army that took it stands where the player clicks.
  const peaceTickUnder = useCallback((province: string | undefined) => {
    if (province !== undefined && peaceRef.current?.includes(province)) {
      dispatch({ type: 'peaceToggle', province })
    }
  }, [])
  const mapArmyClick = useCallback(
    (army: string) => {
      if (peaceRef.current !== null) {
        return peaceTickUnder(gameRef.current.military.armies[army]?.province)
      }
      if (!stateRef.current.picking) handleArmyClick(army)
    },
    [handleArmyClick, peaceTickUnder],
  )
  const mapBattleClick = useCallback(
    (battle: string) => {
      if (peaceRef.current !== null) {
        return peaceTickUnder(gameRef.current.military.battles[battle]?.province)
      }
      if (!stateRef.current.picking) handleBattleClick(battle)
    },
    [handleBattleClick, peaceTickUnder],
  )
  // The counter under the mouse, and the window point under it where its tooltip shows.
  const [counterHover, setCounterHover] = useState<{ id: string; x: number; y: number } | null>(
    null,
  )
  const handleCounterHover = useCallback(
    (id: string | null, at: { x: number; y: number } | null) =>
      setCounterHover(id !== null && at !== null ? { id, ...at } : null),
    [],
  )
  // The zones picked for a patrol, outlined on the map.
  const picked = useMemo(
    () => new Set((state.picking?.zones ?? []).flatMap((key) => provinceIds.get(key) ?? [])),
    [state.picking, provinceIds],
  )
  // In the naval dominance mode, the sea zone under the mouse and the window point where its tooltip shows.
  const [zoneHover, setZoneHover] = useState<{ zone: string; x: number; y: number } | null>(null)
  const handleZoneHover = useCallback(
    (id: number | null, at: { x: number; y: number } | null) => {
      const sea =
        id === null ? undefined : map.provinces.find((p) => p.id === id && p.kind === 'sea')
      setZoneHover(sea && at ? { zone: sea.key, ...at } : null)
    },
    [map],
  )
  const zoneTip =
    zoneHover && state.mapMode === 'navalDominance'
      ? zoneTooltip(game, content.rules, content.text, zoneHover.zone)
      : null
  const navalTip = (id: string) => {
    const view = navalBattleView(game, content.rules, id, content.text)
    return view ? [view.title, view.dayText] : null
  }
  const counterTip =
    counterHover === null
      ? null
      : battles[counterHover.id]
        ? battleTooltip(game, content.rules, counterHover.id, content.text)
        : navalBattles[counterHover.id]
          ? navalTip(counterHover.id)
          : fleets[counterHover.id]
            ? fleetTooltip(game, content.rules, content.text, counterHover.id)
            : counterTooltip(game, content.rules, counterHover.id, content.text)
  const handleRightClick = useCallback(
    (provinceId: number | null, shift: boolean) => {
      if (peaceRef.current !== null) return
      const to = map.provinces.find((p) => p.id === provinceId)
      const fleetId = stateRef.current.selectedFleet
      const fleet = fleetId === null ? undefined : gameRef.current.navy.fleets[fleetId]
      const id = stateRef.current.selectedArmy
      const army = id === null ? undefined : gameRef.current.military.armies[id]
      let refusal: string
      if (fleet && fleet.country === player && to) {
        const result = apply(player, { type: 'moveFleet', fleet: fleet.id, to: to.key })
        if (result.ok) return
        refusal = navyRefusalText(content.text, result.refusal)
      } else {
        if (!army || army.country !== player || !to) return
        const order = armyOrder(gameRef.current, content.rules, player, army.id, to.key, shift)
        const result = apply(player, order)
        if (result.ok) return
        refusal = militaryRefusalText(content.text, result.refusal)
      }
      showNotice(refusal)
    },
    [apply, content, map, player, showNotice],
  )

  const popup = useMemo(
    () => eventPopupView(game, content.rules, player, content.text, provinceName),
    [game, content, player, provinceName],
  )

  const selected = map.provinces.find((p) => p.id === state.selectedProvinceId) ?? null
  const selectedOwner = selected ? (game.provinces[selected.key]?.owner ?? null) : null
  const armyPanel =
    state.selectedArmy === null
      ? null
      : armyView(game, content.rules, state.selectedArmy, content.text, player)
  const fleetPanel =
    state.selectedFleet === null
      ? null
      : fleetView(game, content.rules, state.selectedFleet, content.text, player)
  const navalBattlePanel =
    state.selectedNavalBattle === null
      ? null
      : navalBattleView(game, content.rules, state.selectedNavalBattle, content.text)
  const battlePanel =
    state.selectedBattle === null
      ? null
      : battleView(game, content.rules, state.selectedBattle, content.text)
  const selectedKey = selected?.key ?? null
  const selectedEconomy = useMemo(
    () =>
      selectedKey === null
        ? null
        : provinceEconomyView(game, content.rules, selectedKey, content.text, player),
    [game, content, selectedKey],
  )
  return (
    <ContentProvider content={content}>
      <WikiLinksProvider value={wikiLinks}>
        <div className="app">
          {/* inert while the menu is open: nothing behind it can be clicked or focused */}
          <div
            className="screen"
            inert={state.menuOpen || asking || confirming !== null || failure !== null}
            data-tooltip-layer
          >
            <TopBar
              state={state}
              date={date}
              widestDate={widestGameDate(
                content.text,
                content.rules.calendar,
                content.rules.startDate.year,
              )}
              stats={stats}
              stability={stability}
              diplomacy={diplomacy}
              research={research}
              faction={faction}
              placeholder={meterPlaceholder(content.rules, player)}
              held={held}
              onAction={handleAction}
            />
            <main className="map-area" ref={mapAreaRef} data-drag-area>
              <MapComponent
                map={map}
                home={home}
                mapMode={state.mapMode}
                stability={shades}
                relations={relations}
                dominance={dominance}
                legitimacy={legitimacy}
                picked={picked}
                peace={peaceOnMap}
                highlightProvinceId={peaceHover}
                owners={owners}
                occupied={occupied}
                trade={trade}
                selectedProvinceId={state.selectedProvinceId}
                inputBlocked={state.menuOpen || asking || confirming !== null || failure !== null}
                cover={mapCover}
                focus={focus}
                counters={counters}
                path={path}
                onAction={handleAction}
                onProvinceClick={handleProvinceClick}
                onArmyClick={mapArmyClick}
                onBattleClick={mapBattleClick}
                onFleetClick={mapFleetClick}
                onNavalBattleClick={mapNavalBattleClick}
                onRightClick={handleRightClick}
                onCounterHover={handleCounterHover}
                onZoneHover={handleZoneHover}
              />
              {zoneTip && zoneHover && !counterTip && (
                <div
                  className="tooltip counter-tooltip"
                  data-testid="zone-tooltip"
                  style={{ left: zoneHover.x, top: zoneHover.y }}
                >
                  {zoneTip.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              )}
              {counterTip && counterHover && (
                <div
                  className="tooltip counter-tooltip"
                  data-testid="counter-tooltip"
                  style={{ left: counterHover.x, top: counterHover.y }}
                >
                  {counterTip.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              )}
              {armyPanel && (
                <ArmyPanel
                  view={armyPanel}
                  onCommand={(command) => apply(player, command)}
                  onSelectProvince={selectProvinceByKey}
                  onSelectBattle={handleBattleClick}
                  onClose={() => handleArmyClick(null)}
                />
              )}
              {fleetPanel && (
                <FleetPanel
                  view={fleetPanel}
                  onCommand={(command) => apply(player, command)}
                  onPick={(kind) => dispatch({ type: 'pickStart', kind, fleet: fleetPanel.id })}
                  onSelectPlace={selectProvinceByKey}
                  onSelectBattle={handleNavalBattleClick}
                  onClose={() => handleFleetClick(null)}
                />
              )}
              {navalBattlePanel && (
                <NavalBattlePanel
                  view={navalBattlePanel}
                  onSelectFleet={handleFleetClick}
                  onSelectPlace={selectProvinceByKey}
                  onClose={() => handleNavalBattleClick(null)}
                />
              )}
              {battlePanel && (
                <BattlePanel
                  view={battlePanel}
                  onSelectArmy={handleArmyClick}
                  onSelectProvince={selectProvinceByKey}
                  onClose={() => handleBattleClick(null)}
                />
              )}
              {selected && (
                <ProvincePanel
                  province={selected}
                  owner={selectedOwner}
                  countries={map.countries}
                  ownerName={
                    selectedOwner === null ? null : countryName(game, content.text, selectedOwner)
                  }
                  economy={selectedEconomy}
                  foreign={
                    selectedOwner !== null &&
                    selectedOwner !== player &&
                    game.countries[selectedOwner]
                      ? {
                          relation: content.text.t(UI_TEXT.provinceRelation, {
                            value: wholePoints(relationOf(game, player, selectedOwner)),
                          }),
                          onOpenDiplomacy: () => openDiplomacyOn(selectedOwner),
                        }
                      : null
                  }
                  recruit={recruitOptions(game, content.rules, selected.key, player, content.text)}
                  shipyard={shipyardView(game, content.rules, content.text, player, selected.key)}
                  port={militaryPortView(game, content.rules, content.text, player, selected.key)}
                  colony={colonyView(game, content.rules, content.text, player, selected.key)}
                  onClose={() => dispatch({ type: 'select', provinceId: null })}
                  onCommand={(command) => apply(player, command)}
                  onConfirm={(question, command) => setConfirming({ question, command })}
                  own={selectedOwner === player && selected.kind === 'land'}
                  tab={state.provinceTab}
                  onTab={(tab) => dispatch({ type: 'provinceTab', tab })}
                  armies={
                    selected.kind === 'land'
                      ? provinceArmies(game, content.rules, selected.key, content.text, player)
                      : null
                  }
                  onSelectArmy={handleArmyClick}
                />
              )}
              {state.openPanel === 'wiki' ? (
                <WikiPanel
                  wiki={wiki}
                  nav={state.wiki}
                  keys={keys}
                  onOpen={(articleId) => dispatch({ type: 'wikiOpen', articleId })}
                  onBack={() => dispatch({ type: 'wikiBack' })}
                  onClose={() => handleAction('panel.wiki')}
                />
              ) : state.openPanel === 'government' ? (
                <GovernmentPanel
                  view={governmentView(game, content.rules, player, content.text, provinceName)}
                  advisors={advisorsView(game, content.rules, player, content.text)}
                  family={familyView(game, content.rules, player, content.text)}
                  onCommand={(command) => apply(player, command)}
                  onSelectProvince={selectProvinceByKey}
                  onClose={() => handleAction('panel.government')}
                />
              ) : state.openPanel === 'diplomacy' ? (
                <DiplomacyPanel
                  view={diplomacyView(
                    game,
                    content.rules,
                    player,
                    content.text,
                    state.diplomacyTarget,
                  )}
                  onSelect={openDiplomacyOn}
                  onCommand={(command) => apply(player, command)}
                  onClose={() => handleAction('panel.diplomacy')}
                />
              ) : state.openPanel === 'trade' ? (
                <TradePanel
                  view={tradeView(
                    game,
                    content.rules,
                    player,
                    content.text,
                    state.tradeDraft,
                    state.routeEdit,
                    state.dealFilter,
                  )}
                  onDraft={(draft) => dispatch({ type: 'tradeDraft', draft })}
                  onEdit={(edit) => dispatch({ type: 'routeEdit', edit })}
                  onFilter={(filter) => dispatch({ type: 'dealFilter', filter })}
                  onCommand={(command) => {
                    // A change made closes its editor.
                    const done = apply(player, command).ok
                    if (done && command.type === 'editRoute') {
                      dispatch({ type: 'routeEdit', edit: null })
                    }
                  }}
                  onClose={() => handleAction('panel.trade')}
                />
              ) : state.openPanel === 'military' ? (
                <MilitaryPanel
                  view={militaryPanelView(game, content.rules, player, content.text)}
                  onCommand={(command) => apply(player, command)}
                  onSelectArmy={handleArmyClick}
                  onMakePeace={(war) => dispatch({ type: 'openPeace', war })}
                  onClose={() => handleAction('panel.military')}
                />
              ) : state.openPanel === 'navy' ? (
                <NavyPanel
                  view={navyPanelView(game, content.rules, content.text, player)}
                  onCommand={(command) => apply(player, command)}
                  onSelectFleet={handleFleetClick}
                  onClose={() => handleAction('panel.navy')}
                />
              ) : state.openPanel === 'research' ? (
                <ResearchPanel
                  view={researchPanelView(game, content.rules, player, content.text)}
                  onCommand={(command) => apply(player, command)}
                  onClose={() => handleAction('panel.research')}
                />
              ) : state.openPanel === 'faction' ? (
                <FactionPanel
                  view={factionView(game, content.rules, player, content.text)}
                  onCommand={(command) => apply(player, command)}
                  onClose={() => handleAction('panel.faction')}
                />
              ) : state.openPanel === 'worldLog' ? (
                <WorldLogPanel
                  view={(onlyTouching) =>
                    worldLogView(game, content.rules, content.text, player, onlyTouching)
                  }
                  onSelectCountry={openDiplomacyOn}
                  onClose={() => handleAction('panel.worldLog')}
                />
              ) : state.openPanel === 'economy' ? (
                <EconomyPanel
                  nonCores={nonCoresView(game, content.rules, player, content.text)}
                  classes={countryClassesView(game, content.rules, player, content.text)}
                  onSelectProvince={selectProvinceByKey}
                  onClose={() => handleAction('panel.economy')}
                />
              ) : state.openPanel === 'decisions' ? (
                <DecisionsPanel
                  rows={decisionsView(game, content.rules, player, content.text)}
                  ongoing={ongoingView(game, content.rules, player, content.text)}
                  chronicle={chronicleView(game, content.rules, content.text)}
                  onCommand={(command) => apply(player, command)}
                  onClose={() => handleAction('panel.decisions')}
                />
              ) : (
                state.openPanel && <SidePanel panel={state.openPanel} onAction={handleAction} />
              )}
              {state.picking && (
                <div className="zone-picker" data-testid="zone-picker" role="status">
                  <span>
                    {content.text.t(
                      state.picking.kind === 'patrol'
                        ? UI_TEXT.navyPatrolPrompt
                        : state.picking.kind === 'raid'
                          ? UI_TEXT.navyRaidPrompt
                          : UI_TEXT.navySupportPrompt,
                    )}
                  </span>
                  <span>
                    {state.picking.zones
                      .map(textProvinceName(content.text))
                      .join(content.text.t(UI_TEXT.listSeparator))}
                  </span>
                  {state.picking.kind === 'patrol' && (
                    <GameButton
                      label={content.text.t(UI_TEXT.navyPickDone)}
                      tooltip={content.text.t(UI_TEXT.navyPickDoneTip)}
                      disabled={state.picking.zones.length === 0}
                      testId="zone-picker-done"
                      onPress={finishPicking}
                    />
                  )}
                </div>
              )}
              {warBox !== null && (
                <WarPointsBox
                  view={warBox}
                  onOpenPeace={(war) => dispatch({ type: 'openPeace', war })}
                  onOpenMilitary={() => {
                    if (state.openPanel !== 'military') handleAction('panel.military')
                  }}
                />
              )}
              {state.mapMode === 'luxuries' && <LuxuryLegend kinds={content.map.luxuries} />}
              {notice !== null && (
                <div className="map-notice" data-testid="map-notice" role="status">
                  {notice}
                </div>
              )}
              {peaceWar !== null && warById(game, peaceWar) && (
                <PeaceDialog
                  key={peaceWar}
                  game={game}
                  rules={content.rules}
                  player={player}
                  war={peaceWar}
                  locked={owed !== null && owed.id === peaceWar}
                  ticked={state.peaceTicked}
                  onToggle={(province) => dispatch({ type: 'peaceToggle', province })}
                  onHover={(province) =>
                    setPeaceHover(province === null ? null : (provinceIds.get(province) ?? null))
                  }
                  onOffer={(offer) => {
                    if (apply(player, { type: 'offerPeace', ...offer }).ok) {
                      dispatch({ type: 'closePeace' })
                    }
                  }}
                  onClose={() => dispatch({ type: 'closePeace' })}
                />
              )}
              {popup && (
                <EventPopup
                  key={popup.instance}
                  view={popup}
                  onCommand={(command) => apply(player, command)}
                  onSelectProvince={selectProvinceByKey}
                />
              )}
              <NewsStack
                game={game}
                frames={frames}
                running={!state.paused && !state.menuOpen}
                onOpenLog={() => {
                  if (stateRef.current.openPanel !== 'worldLog') handleAction('panel.worldLog')
                }}
                onShowProvince={showProvince}
                onShowCountry={openDiplomacyOn}
              />
            </main>
            <BottomBar state={state} regionalMeter={regionalMeter} onAction={handleAction} />
          </div>
          {state.menuOpen && state.menuScreen === 'save' && (
            <SaveDialog
              saves={saves}
              defaultName={defaultSaveName(gameRef.current, content)}
              onSave={saveFromMenu}
              onBack={backToMenu}
            />
          )}
          {state.menuOpen && state.menuScreen === 'load' && (
            <LoadScreen
              saves={saves}
              stamp={stamp}
              onLoad={onLoad}
              onBack={backToMenu}
              askFirst
              escapeKey={false}
            />
          )}
          {state.menuOpen && state.menuScreen === 'settings' && (
            <SettingsScreen onBack={backToMenu} />
          )}
          {state.menuOpen && state.menuScreen === 'main' && (
            <GameMenu
              onAction={handleAction}
              onOpenSave={() => dispatch({ type: 'menuScreen', screen: 'save' })}
              onOpenLoad={() => dispatch({ type: 'menuScreen', screen: 'load' })}
              onOpenSettings={() => dispatch({ type: 'menuScreen', screen: 'settings' })}
              onExit={() => windowApi.quit()}
              onExitToTitle={() => onExitToTitle?.()}
              onEndCampaign={
                game.campaign.yearEnd === 'kept'
                  ? () => onCampaignEnd?.(gameRef.current, false)
                  : undefined
              }
            />
          )}
          {confirming && !state.menuOpen && (
            <ConfirmDialog
              question={confirming.question}
              yes={content.text.t(
                confirming.command.type === 'demolish'
                  ? UI_TEXT.demolishYes
                  : UI_TEXT.integrationCancel,
              )}
              no={content.text.t(
                confirming.command.type === 'demolish'
                  ? UI_TEXT.demolishNo
                  : UI_TEXT.integrationKeep,
              )}
              onYes={() => {
                apply(player, confirming.command)
                setConfirming(null)
              }}
              onNo={() => setConfirming(null)}
            />
          )}
          {failure && !state.menuOpen && (
            <DayErrorDialog
              title={content.text.t(UI_TEXT.dayErrorTitle)}
              help={content.text.t(UI_TEXT.dayErrorHelp)}
              close={content.text.t(UI_TEXT.dayErrorClose)}
              error={failure}
              onClose={() => {
                // Closed paused: unpausing tries the day again.
                dispatch({ type: 'pause' })
                dismissFailure()
              }}
            />
          )}
          {asking && !state.menuOpen && (
            <YearEndDialog
              onEnd={() => onCampaignEnd?.(gameRef.current, false)}
              onKeep={() => apply(player, { type: 'keepPlaying' })}
            />
          )}
        </div>
      </WikiLinksProvider>
    </ContentProvider>
  )
}

/** Every land province's owner and occupier, as a string: equal strings draw the same map. */
function ownerSignature(game: GameState, map: GameMap): string {
  return map.provinces
    .map((p) => {
      const here = game.provinces[p.key]
      return here ? `${here.owner ?? ''}/${here.occupier ?? ''}` : ''
    })
    .join(',')
}
