import { defaultKeyBindings, type ActionId } from '../data/key-bindings'
import { PANELS, type PanelId } from './ui-state'

// Every localization key the code asks for is named here, so a test can check that English has all of them.
// The text itself lives in content/base/localization/en/.

/** Keys for fixed pieces of the UI. */
export const UI_TEXT = {
  tooltipHotkey: 'ui.tooltip.hotkey',
  tooltipNote: 'ui.tooltip.note',
  tooltipSee: 'ui.tooltip.see',
  resource: 'ui.topBar.resource',
  luxuries: 'ui.topBar.luxuries',
  placeholderStat: 'ui.topBar.placeholderStat',
  stability: 'ui.topBar.stability',
  factionMeter: 'ui.topBar.factionMeter',
  play: 'ui.topBar.play',
  pause: 'ui.topBar.pause',
  speed: 'ui.topBar.speed',
  pausedSpeed: 'ui.topBar.pausedSpeed',
  slowDown: 'ui.topBar.slowDown',
  speedUp: 'ui.topBar.speedUp',
  panelsNav: 'ui.bottomBar.panels',
  mapModesNav: 'ui.bottomBar.mapModes',
  mapModesLabel: 'ui.bottomBar.mapModesLabel',
  menuTitle: 'ui.menu.title',
  resume: 'ui.menu.resume',
  save: 'ui.menu.save',
  load: 'ui.menu.load',
  settings: 'ui.menu.settings',
  exitGame: 'ui.menu.exitGame',
  close: 'ui.panel.close',
  comingInPhase: 'ui.panel.comingInPhase',
  provinceId: 'ui.province.id',
  provinceTerrain: 'ui.province.terrain',
  provinceOwner: 'ui.province.owner',
  unowned: 'ui.province.unowned',
  seaZone: 'ui.province.seaZone',
  wasteland: 'ui.province.wasteland',
  provinceRegion: 'ui.province.region',
  provinceFeatures: 'ui.province.features',
  provinceSectionProvince: 'ui.province.sectionProvince',
  provinceSectionProduces: 'ui.province.sectionProduces',
  provinceSectionBuildings: 'ui.province.sectionBuildings',
  provincePopulation: 'ui.province.population',
  provinceInfrastructure: 'ui.province.infrastructure',
  provinceInfrastructureLevel: 'ui.province.infrastructureLevel',
  provincePerMonth: 'ui.province.perMonth',
  provinceEats: 'ui.province.eats',
  provinceTax: 'ui.province.tax',
  provinceUpkeep: 'ui.province.upkeep',
  provinceCorruptionRate: 'ui.province.corruptionRate',
  provinceFarmBase: 'ui.province.farmBase',
  provinceFarmTerrain: 'ui.province.farmTerrain',
  provinceFarmBuildings: 'ui.province.farmBuildings',
  provinceFarmHarvest: 'ui.province.farmHarvest',
  provinceFarmFlat: 'ui.province.farmFlat',
  provinceFarmStability: 'ui.province.farmStability',
  provinceGrew: 'ui.province.grew',
  provinceMovedAway: 'ui.province.movedAway',
  provinceMovedIn: 'ui.province.movedIn',
  provinceDied: 'ui.province.died',
  provinceNoChangeYet: 'ui.province.noChangeYet',
  provinceUnownedNoChange: 'ui.province.unownedNoChange',
  listSeparator: 'ui.list.separator',
  comingLater: 'ui.coming.laterPhase',
  comingPhase14: 'ui.coming.phase14',
  wikiSearchLabel: 'ui.wiki.searchLabel',
  wikiSearchPlaceholder: 'ui.wiki.searchPlaceholder',
  wikiNoResults: 'ui.wiki.noResults',
  wikiBack: 'ui.wiki.back',
  wikiBackTooltip: 'ui.wiki.backTooltip',
  wikiMissingArticle: 'ui.wiki.missingArticle',
  wikiArticles: 'ui.wiki.articles',
  wikiSearchResults: 'ui.wiki.searchResults',
  wikiKeyOr: 'ui.wiki.keyOr',
  hotkeysAction: 'ui.wiki.hotkeys.action',
  hotkeysKeys: 'ui.wiki.hotkeys.keys',
  hotkeysNotes: 'ui.wiki.hotkeys.notes',
  speedsSpeed: 'ui.wiki.speeds.speed',
  speedsDaysPerSecond: 'ui.wiki.speeds.daysPerSecond',
  speedsTimePerDay: 'ui.wiki.speeds.timePerDay',
  terrainsColor: 'ui.wiki.terrains.color',
  terrainsTerrain: 'ui.wiki.terrains.terrain',
  countriesCountry: 'ui.wiki.countries.country',
  countriesCapital: 'ui.wiki.countries.capital',
  countriesProvinces: 'ui.wiki.countries.provinces',
  buildingsBuilding: 'ui.wiki.buildings.building',
  buildingsEffect: 'ui.wiki.buildings.effect',
  buildingsWhere: 'ui.wiki.buildings.where',
  buildingsGold: 'ui.wiki.buildings.gold',
  buildingsGoods: 'ui.wiki.buildings.goods',
  buildingsDays: 'ui.wiki.buildings.days',
  buildingsUpkeep: 'ui.wiki.buildings.upkeep',
  buildingsUpkeepValue: 'ui.wiki.buildings.upkeepValue',
  buildingsInfrastructure: 'ui.wiki.buildings.infrastructure',
  buildingsInfrastructureEffect: 'ui.wiki.buildings.infrastructureEffect',
  buildingsInfrastructureWhere: 'ui.wiki.buildings.infrastructureWhere',
  buildingsPerLevel: 'ui.wiki.buildings.perLevel',
  countriesPlayable: 'ui.wiki.countries.playable',
  countriesYes: 'ui.wiki.countries.yes',
  countriesNo: 'ui.wiki.countries.no',
  econLastMonth: 'ui.econ.lastMonth',
  econThisMonth: 'ui.econ.thisMonth',
  econTax: 'ui.econ.tax',
  econCorruption: 'ui.econ.corruption',
  provinceSectionBuild: 'ui.province.sectionBuild',
  provinceConstructing: 'ui.province.constructing',
  provinceInfrastructureProject: 'ui.province.infrastructureProject',
  buildButton: 'ui.build.button',
  raiseButton: 'ui.build.raise',
  buildCost: 'ui.build.cost',
  raiseCost: 'ui.build.raiseCost',
  buildRefusedCost: 'ui.build.refusedCost',
  buildNotYours: 'ui.build.notYours',
  buildUnknown: 'ui.build.unknown',
  buildNeedsCapital: 'ui.build.needsCapital',
  buildNeedsFeature: 'ui.build.needsFeature',
  buildNotTerrain: 'ui.build.notTerrain',
  buildNotFeature: 'ui.build.notFeature',
  buildAlreadyBuilt: 'ui.build.alreadyBuilt',
  buildBusy: 'ui.build.busy',
  buildNoSlot: 'ui.build.noSlot',
  buildNeedGold: 'ui.build.needGold',
  buildNeedGoods: 'ui.build.needGoods',
  buildMaxInfrastructure: 'ui.build.maxInfrastructure',
  buildInRevolt: 'ui.build.inRevolt',
  taxUnknown: 'ui.tax.unknown',
  econUpkeep: 'ui.econ.upkeep',
  econConstruction: 'ui.econ.construction',
  econFarming: 'ui.econ.farming',
  econEaten: 'ui.econ.eaten',
  econSpoiled: 'ui.econ.spoiled',
  econMined: 'ui.econ.mined',
  econWorkshops: 'ui.econ.workshops',
  econMade: 'ui.econ.made',
  econLuxuriesMade: 'ui.econ.luxuriesMade',
  econLuxuriesWanted: 'ui.econ.luxuriesWanted',
  econHarvest: 'ui.econ.harvest',
  econStored: 'ui.econ.stored',
  econUnmet: 'ui.econ.unmet',
  econShortageLater: 'ui.econ.shortageLater',
  econTaxNote: 'ui.econ.taxNote',
} as const

/** The plural key for how long one day takes at a speed, e.g. "2 seconds". */
export const SPEED_PER_DAY = 'wiki.speeds.perDay'

/** The plural key for a number of days to build, e.g. "137 days". */
export const BUILD_DAYS = 'ui.build.days'

/** The resources the top bar shows, in order. Manpower stays a placeholder until Phase 6. */
export const RESOURCE_IDS = [
  'gold',
  'food',
  'minerals',
  'equipment',
  'goods',
  'luxuries',
  'manpower',
] as const
export type ResourceId = (typeof RESOURCE_IDS)[number]

/** What an action does, as the Hotkeys table shows it. */
export const actionNameKey = (action: ActionId) => `action.${action}.name`
export const panelTitleKey = (panel: PanelId) => `panel.${panel}.title`
/** A map-mode button's name, from its action, e.g. `mapMode.tradeRoutes` → "Trade routes". */
export const mapModeNameKey = (action: ActionId) => `ui.mapMode.${action.slice('mapMode.'.length)}`
export const resourceNameKey = (resource: ResourceId) => `resource.${resource}.name`
/** Terrain, feature and region names are data keys: the loader checks them against the map files. */
export const terrainNameKey = (terrain: string) => `terrain.${terrain}.name`
export const featureNameKey = (feature: string) => `feature.${feature}.name`
export const regionNameKey = (region: string) => `region.${region}.name`

/** Every key the code can ask for. */
export function allCodeKeys(): string[] {
  const actions = Object.keys(defaultKeyBindings) as ActionId[]
  return [
    ...Object.values(UI_TEXT),
    `${SPEED_PER_DAY}.one`,
    `${SPEED_PER_DAY}.other`,
    `${BUILD_DAYS}.one`,
    `${BUILD_DAYS}.other`,
    ...actions.map(actionNameKey),
    ...actions.filter((a) => a.startsWith('mapMode.')).map(mapModeNameKey),
    ...PANELS.map((p) => panelTitleKey(p.id)),
    ...RESOURCE_IDS.map(resourceNameKey),
  ]
}
