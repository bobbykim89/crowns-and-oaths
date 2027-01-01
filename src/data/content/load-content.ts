import { AI_FILE, checkAi, checkAiStages, toAiRules, toWorldRules } from './ai-content'
import { aiSchema } from './ai-schemas'
import type { GameRules, ProvinceRules, SeaZoneRules } from '../../sim'
import { fixed, percent } from '../../sim/fixed'
import type { ArticleSource, WikiTopic } from '../../wiki/library'
import { createText, parseLocalization, type Text, type TextTable } from '../localization'
import type { z } from '../zod'
import { ringArea, ringCentroid } from '../map/geometry'
import { decodeProvinceImage, type ProvinceImage } from '../map/png'
import {
  checkBuildingsFile,
  checkScenarioEconomy,
  ECONOMY_FILES,
  checkGovernmentFile,
  toBuildingRules,
  toEconomyRules,
  toGovernmentRules,
  toAdvisorRules,
  toFarming,
} from './economy-content'
import {
  checkDecisions,
  checkEvents,
  EVENT_FILES,
  eventTextKeys,
  toDecisions,
  toEventRules,
  toTasks,
  checkTasks,
} from './event-content'
import {
  decisionsSchema,
  tasksSchema,
  eventsConfigSchema,
  eventsFileSchema,
  type EventFile,
} from './event-schemas'
import {
  checkDynasties,
  checkDynastyEvents,
  DYNASTY_FILES,
  dynastyTextKeys,
  toDynastyRules,
  toStartDynasties,
} from './dynasty-content'
import { dynastiesSchema, dynastySchema, traitsSchema } from './dynasty-schemas'
import {
  checkRelations,
  DIPLOMACY_FILES,
  diplomacyTextKeys,
  toDiplomacyRules,
  toStartRelations,
} from './diplomacy-content'
import { diplomacySchema, relationsSchema } from './diplomacy-schemas'
import { luxuriesSchema, LUXURY_FILE, luxuryTextKeys, toLuxuryRules } from './luxury-content'
import { TRADE_FILE, toTradeRules, tradeSchema, tradeTextKeys } from './trade-content'
import {
  armiesSchema,
  checkArmies,
  checkClaims,
  checkMilitary,
  claimsSchema,
  MILITARY_FILES,
  militarySchema,
  militaryTextKeys,
  rostersSchema,
  toMilitaryRules,
  unitsSchema,
} from './military-content'
import type { Country, GameMap, Province } from './game-map'
import { checkProvinceList, MAP_FILES, traceImage } from './load-map'
import {
  checkFleets,
  checkShips,
  fleetsSchema,
  NAVY_FILES,
  navySchema,
  shipsSchema,
  toNavyRules,
  toStartFleets,
} from './navy-content'
import {
  checkHeritage,
  HERITAGE_FILE,
  heritageSchema,
  heritageTextKeys,
  toHeritageRules,
} from './heritage-content'
import {
  checkResearch,
  RESEARCH_FILES,
  researchSchema,
  researchStartSchema,
  researchTextKeys,
  toResearchRules,
  toStartResearch,
} from './research-content'
import {
  checkCoalUnits,
  checkGoals,
  checkFactions,
  checkSlaveShares,
  toSlaveShares,
  FACTION_FILE,
  factionsSchema,
  factionTextKeys,
  toFactionRules,
} from './faction-content'
import type { PackFiles } from './pack-files'
import {
  buildingsSchema,
  calendarSchema,
  countriesSchema,
  economySchema,
  governmentSchema,
  advisorsSchema,
  packSchema,
  provincesSchema,
  regionsSchema,
  scenarioSchema,
  speedsSchema,
  difficultySchema,
  terrainSchema,
  wikiTopicsSchema,
} from './schemas'

/** The one scenario Phase 4 loads. */
export const BASE_SCENARIO = '149'

/** Days per second at speeds x1 to x5. */
export type SpeedTable = readonly [number, number, number, number, number]

/** Everything the game needs from its content pack, checked and assembled. */
export interface GameContent {
  pack: { id: string; name: string; version: string }
  /** The data the game rules take. */
  rules: GameRules
  speeds: SpeedTable
  map: GameMap
  /** The country Home centers on until faction select exists. */
  defaultCountry: string
  text: Text
  wiki: { sources: readonly ArticleSource[]; topics: readonly WikiTopic[]; start: string }
  /** The language `text` and the wiki are in: a folder ID under `localization/`. */
  language: string
  /** Every language the pack has, each by its own name; English first. */
  languages: readonly { id: string; name: string }[]
  /** Each language's text and wiki, English beneath; only `contentInLanguage` reads it. */
  locales: ReadonlyMap<string, Locale>
}

/** One language's text, with English beneath, and its wiki articles, English where it has none. */
export interface Locale {
  text: Text
  sources: readonly ArticleSource[]
}

export type ContentResult =
  { ok: true; content: GameContent } | { ok: false; problems: readonly string[] }

const FILES = {
  pack: 'pack.json',
  calendar: 'common/calendar.json',
  speeds: 'common/speeds.json',
  difficulty: 'common/difficulty.json',
  countries: 'common/countries.json',
  provinces: MAP_FILES.provinces,
  scenario: `scenarios/${BASE_SCENARIO}/scenario.json`,
  topics: 'wiki/topics.json',
} as const
const ENGLISH = 'localization/en'

/** Files saved by some Windows editors start with a byte-order mark, which JSON.parse rejects. */
const withoutBom = (text: string) => text.replace(/^\uFEFF/, '')

/**
 * Checks a content pack and assembles it for the game. Every problem is reported, each as
 * "file: field: message", rather than stopping at the first.
 */
export function loadContent(
  files: PackFiles,
  options: { onMissingText?: (key: string) => void } = {},
): ContentResult {
  const problems: string[] = []
  const report = (file: string, field: string | null, message: string) =>
    problems.push(field === null ? `${file}: ${message}` : `${file}: ${field}: ${message}`)

  function read<T>(file: string, schema: z.ZodType<T>): T | undefined {
    const raw = files[file]
    if (raw === undefined) {
      report(file, '(file)', 'missing')
      return undefined
    }
    if (typeof raw !== 'string') {
      report(file, '(file)', 'not a text file')
      return undefined
    }
    let value: unknown
    try {
      value = JSON.parse(withoutBom(raw))
    } catch (e) {
      report(file, '(file)', `not valid JSON: ${(e as Error).message}`)
      return undefined
    }
    const result = schema.safeParse(value)
    if (result.success) return result.data
    for (const issue of result.error.issues) {
      report(file, issue.path.join('.') || '(file)', issue.message)
    }
    return undefined
  }

  const pack = read(FILES.pack, packSchema)
  const calendar = read(FILES.calendar, calendarSchema)
  const speeds = read(FILES.speeds, speedsSchema)
  const difficultyFile = read(FILES.difficulty, difficultySchema)
  const countries = read(FILES.countries, countriesSchema)?.countries
  const provinces = read(FILES.provinces, provincesSchema)
  const terrain = read(MAP_FILES.terrain, terrainSchema)
  const regions = read(MAP_FILES.regions, regionsSchema)
  const luxuriesFile = read(LUXURY_FILE, luxuriesSchema)
  const scenario = read(FILES.scenario, scenarioSchema)
  const topics = read(FILES.topics, wikiTopicsSchema)
  const economyFile = read(ECONOMY_FILES.economy, economySchema)
  const buildingsFile = read(ECONOMY_FILES.buildings, buildingsSchema)
  const buildingRules = buildingsFile && toBuildingRules(buildingsFile)
  const governmentFile = read(ECONOMY_FILES.government, governmentSchema)
  const advisorsFile = read(ECONOMY_FILES.advisors, advisorsSchema)
  const eventsConfig = read(EVENT_FILES.config, eventsConfigSchema)
  const decisionsFile = read(EVENT_FILES.decisions, decisionsSchema)
  const tasksFile = read(EVENT_FILES.tasks, tasksSchema)
  const traitsFile = read(DYNASTY_FILES.traits, traitsSchema)
  const dynastyFile = read(DYNASTY_FILES.dynasty, dynastySchema)
  const dynastiesFile = read(DYNASTY_FILES.dynasties, dynastiesSchema)
  const diplomacyFile = read(DIPLOMACY_FILES.diplomacy, diplomacySchema)
  const relationsFile = read(DIPLOMACY_FILES.relations, relationsSchema)
  const tradeFile = read(TRADE_FILE, tradeSchema)
  const unitsFile = read(MILITARY_FILES.units, unitsSchema)
  const rostersFile = read(MILITARY_FILES.rosters, rostersSchema)
  const militaryFile = read(MILITARY_FILES.military, militarySchema)
  const armiesFile = read(MILITARY_FILES.armies, armiesSchema)
  const claimsFile = read(MILITARY_FILES.claims, claimsSchema)
  const shipsFile = read(NAVY_FILES.ships, shipsSchema)
  const navyFile = read(NAVY_FILES.navy, navySchema)
  const fleetsFile = read(NAVY_FILES.fleets, fleetsSchema)
  const researchFile = read(RESEARCH_FILES.research, researchSchema)
  const researchStart = read(RESEARCH_FILES.start, researchStartSchema)
  const heritageFile = read(HERITAGE_FILE, heritageSchema)
  const factionsFile = read(FACTION_FILE, factionsSchema)
  const aiFile = read(AI_FILE, aiSchema)
  // Every file in common/events/, in path order; event IDs are unique across them.
  const eventFiles = Object.keys(files)
    .filter((path) => path.startsWith(EVENT_FILES.folder) && path.endsWith('.json'))
    .sort()
    .map((path) => ({ path, file: read(path, eventsFileSchema) }))
  const events: EventFile[] = []
  {
    const seen = new Set<string>()
    for (const { path, file } of eventFiles) {
      for (const event of file?.events ?? []) {
        if (seen.has(event.id)) report(path, 'events', `duplicate event "${event.id}"`)
        seen.add(event.id)
        events.push(event)
      }
    }
  }

  /** The text of a file the caller already knows exists, or undefined (reported) if it isn't text. */
  const textOf = (path: string): string | undefined => {
    const raw = files[path]!
    if (typeof raw === 'string') return withoutBom(raw)
    report(path, '(file)', 'not a text file')
    return undefined
  }

  const english = parseLocalization(
    Object.keys(files)
      .filter((path) => path.startsWith(`${ENGLISH}/`) && path.endsWith('.yaml'))
      .sort()
      .flatMap((path) => {
        const text = textOf(path)
        return text === undefined ? [] : [{ path, text }]
      }),
  )
  problems.push(...english.problems)

  /** A language's wiki articles, from `wiki/<language>/`, by ID. */
  const articlesIn = (language: string): ArticleSource[] =>
    Object.keys(files)
      .filter(
        (path) => path.startsWith(`wiki/${language}/`) && /^wiki\/[^/]+\/[^/]+\.md$/.test(path),
      )
      .flatMap((path) => {
        const source = textOf(path)
        return source === undefined
          ? []
          : [{ id: path.slice(`wiki/${language}/`.length, -'.md'.length), source }]
      })
      .sort((a, b) => a.id.localeCompare(b.id))
  const sources = articlesIn('en')

  // Every other language folder: parsed and checked now, so a broken one shows on the error screen.
  const languageIds = [
    ...new Set(
      Object.keys(files).flatMap((path) => {
        const m = /^localization\/([^/]+)\/[^/]+\.yaml$/.exec(path)
        return m ? [m[1]!] : []
      }),
    ),
  ].sort((a, b) => (a === 'en' ? -1 : b === 'en' ? 1 : a.localeCompare(b)))
  const others = new Map<string, { table: TextTable; sources: ArticleSource[] }>()
  for (const id of languageIds) {
    if (id === 'en') continue
    const parsed = parseLocalization(
      Object.keys(files)
        .filter((path) => path.startsWith(`localization/${id}/`) && path.endsWith('.yaml'))
        .sort()
        .flatMap((path) => {
          const text = textOf(path)
          return text === undefined ? [] : [{ path, text }]
        }),
    )
    problems.push(...parsed.problems)
    others.set(id, { table: parsed.table, sources: articlesIn(id) })
  }
  for (const id of languageIds) {
    const table = id === 'en' ? english.table : others.get(id)!.table
    const broken = id === 'en' ? english.problems.length > 0 : false
    if (!broken && !table.has('language.name')) {
      report(`localization/${id}`, 'language.name', 'missing')
    }
  }

  // The map: the province list, then the image.
  const provinceById = new Map<string, NonNullable<typeof provinces>['provinces'][number]>()
  provinces?.provinces.forEach((p) => provinceById.set(p.id, p))
  if (provinces) checkProvinceList(provinces.provinces, terrain, regions, luxuriesFile, report)
  let image: ProvinceImage | undefined
  const imageBytes = files[MAP_FILES.image]
  if (imageBytes === undefined) report(MAP_FILES.image, '(file)', 'missing')
  else if (typeof imageBytes === 'string') report(MAP_FILES.image, '(file)', 'not a PNG image')
  else {
    const decoded = decodeProvinceImage(imageBytes, MAP_FILES.image)
    if (decoded.ok) image = decoded.image
    else problems.push(...decoded.problems)
  }
  const shapes = image && provinces ? traceImage(image, provinces.provinces, report) : undefined

  const countryIds = new Set<string>()
  countries?.forEach((c, i) => {
    if (countryIds.has(c.id))
      report(FILES.countries, `countries.${i}.id`, `duplicate country "${c.id}"`)
    countryIds.add(c.id)
  })

  // Rules between the scenario and the definitions.
  if (scenario && calendar) {
    const { month, day } = scenario.startDate
    const length = calendar.months[month - 1]?.days
    if (length === undefined || day > length) {
      report(FILES.scenario, 'startDate', 'this date is not in the calendar')
    }
  }
  if (scenario && provinces && countries) {
    for (const [provinceId, countryId] of Object.entries(scenario.owners)) {
      const field = `owners.${provinceId}`
      const province = provinceById.get(provinceId)
      if (!province) report(FILES.scenario, field, 'unknown province')
      else if (!countryIds.has(countryId)) {
        report(FILES.scenario, field, `unknown country "${countryId}"`)
      } else if (province.kind === 'sea') report(FILES.scenario, field, "a sea zone can't be owned")
      else if (province.kind === 'wasteland') {
        report(FILES.scenario, field, "wasteland can't be owned")
      }
    }
    for (const [countryId, provinceId] of Object.entries(scenario.capitals)) {
      const field = `capitals.${countryId}`
      if (!countryIds.has(countryId)) {
        report(FILES.scenario, field, 'unknown country')
        continue
      }
      const province = provinceById.get(provinceId)
      const owned =
        province?.kind === 'land' &&
        Object.hasOwn(scenario.owners, provinceId) &&
        scenario.owners[provinceId] === countryId
      if (!owned) {
        report(
          FILES.scenario,
          field,
          `"${provinceId}" is not a land province owned by ${countryId}`,
        )
      }
    }
    for (const countryId of Object.keys(scenario.stars)) {
      const field = `stars.${countryId}`
      const country = countries.find((c) => c.id === countryId)
      if (!country) report(FILES.scenario, field, 'unknown country')
      else if (!country.playable) report(FILES.scenario, field, "it can't be played")
    }
    for (const c of countries) {
      if (c.playable && !Object.hasOwn(scenario.stars, c.id)) {
        report(FILES.scenario, `stars.${c.id}`, 'missing: it can be played')
      }
    }
    const fallback = scenario.defaultCountry
    if (!countryIds.has(fallback)) {
      report(FILES.scenario, 'defaultCountry', `unknown country "${fallback}"`)
    } else if (!Object.hasOwn(scenario.capitals, fallback)) {
      report(FILES.scenario, 'defaultCountry', `${fallback} has no capital`)
    }
  }
  if (buildingsFile && terrain) checkBuildingsFile(buildingsFile, terrain, report)
  if (aiFile && countries && factionsFile && advisorsFile && governmentFile && calendar) {
    const factionIds = new Set([
      ...factionsFile.factions.map((f) => f.id),
      ...countries.flatMap((c) => (c.faction === undefined ? [] : [c.faction])),
    ])
    const known = {
      countries: new Set(countries.map((c) => c.id)),
      factions: factionIds,
      advisorTypes: new Set(advisorsFile.types.map((t) => t.id)),
      taxLevels: new Set(governmentFile.taxLevels.map((l) => l.id)),
      months: calendar.months.length,
      meters: new Map(factionsFile.factions.map((f) => [f.id, new Set(f.meters.map((m) => m.id))])),
      decisions: decisionsFile ? new Set(decisionsFile.decisions.map((d) => d.id)) : null,
    }
    checkAi(aiFile, known, report)
  }
  if (governmentFile && economyFile) checkGovernmentFile(governmentFile, economyFile, report)
  if (countries && governmentFile && economyFile && buildingsFile && dynastyFile) {
    const known = {
      countries: new Set(countries.map((c) => c.id)),
      taxLevels: new Set(governmentFile.taxLevels.map((l) => l.id)),
      harvests: new Set(economyFile.harvests.map((h) => h.id)),
      buildings: new Set(buildingsFile.buildings.map((b) => b.id)),
      plots: new Set(dynastyFile.plots.map((p) => p.id)),
      matches: dynastyFile.marriage.matches,
      factions: new Set(factionsFile?.factions.map((f) => f.id) ?? []),
      meters: new Set(factionsFile?.factions.flatMap((f) => f.meters.map((m) => m.id)) ?? []),
      regionalMeters: new Set(
        factionsFile?.factions.flatMap((f) =>
          f.meters.filter((m) => m.regional !== undefined).map((m) => m.id),
        ) ?? [],
      ),
      regions: new Set(regions?.regions.map((r) => r.id) ?? []),
      decisions: new Set(decisionsFile?.decisions.map((d) => d.id) ?? []),
      tasks: new Set(tasksFile?.tasks.map((t) => t.id) ?? []),
      rolls: new Set(Object.keys(eventsConfig?.rolls ?? {})),
    }
    for (const { path, file } of eventFiles) {
      if (file) checkEvents(path, file.events, known, report)
    }
    if (decisionsFile) checkDecisions(decisionsFile, known, report)
    if (tasksFile) checkTasks(tasksFile, known, report)
    if (aiFile) checkAiStages(aiFile, known, report)
  }
  if (countries && factionsFile && scenario) {
    // An event file that failed to load would hide its events: the triggers' events wait for it.
    const eventIds = eventFiles.every((f) => f.file) ? new Set(events.map((e) => e.id)) : null
    checkFactions(
      factionsFile,
      countries,
      scenario.meters,
      eventIds,
      regions ? new Set(regions.regions.map((r) => r.id)) : null,
      report,
    )
  }
  if (countries && factionsFile) {
    checkGoals(
      factionsFile,
      {
        regions: regions ? new Set(regions.regions.map((r) => r.id)) : null,
        countries: new Set(countries.map((c) => c.id)),
        decisions: decisionsFile ? new Set(decisionsFile.decisions.map((d) => d.id)) : null,
      },
      report,
    )
  }
  if (factionsFile && unitsFile) {
    checkCoalUnits(factionsFile, new Set(unitsFile.units.map((u) => u.id)), report)
  }
  if (scenario && regions) {
    checkSlaveShares(scenario.slaves, new Set(regions.regions.map((r) => r.id)), report)
  }
  if (scenario && provinces) {
    const seas = new Set(provinces.provinces.filter((p) => p.kind === 'sea').map((p) => p.id))
    scenario.colonialLanes.forEach((zone, i) => {
      if (!seas.has(zone))
        report(FILES.scenario, `colonialLanes.${i}`, `unknown sea zone "${zone}"`)
    })
  }
  if (countries && buildingRules && unitsFile && researchFile && researchStart) {
    checkResearch(
      researchFile,
      researchStart,
      {
        countries: new Set(countries.map((c) => c.id)),
        buildings: buildingRules.buildings,
        units: unitsFile.units.map((u) => u.id),
      },
      report,
    )
  }
  if (countries && regions && terrain && unitsFile && heritageFile) {
    checkHeritage(
      heritageFile,
      {
        countries: new Set(countries.map((c) => c.id)),
        regions: new Set(regions.regions.map((r) => r.id)),
        tags: [...new Set(unitsFile.units.flatMap((u) => u.tags))],
        terrains: terrain.terrains.map((t) => t.id),
      },
      report,
    )
  }
  if (countries && dynastyFile && traitsFile && dynastiesFile) {
    checkDynasties(countries, dynastyFile, traitsFile, dynastiesFile, report)
  }
  if (countries && relationsFile) {
    // A dormant country has no starting attitudes: it is in no relations faction.
    checkRelations(
      relationsFile,
      countries.filter((c) => !c.dormant).map((c) => c.id),
      report,
    )
  }
  if (countries && terrain && provinces && unitsFile && rostersFile && militaryFile) {
    checkMilitary(
      { units: unitsFile, rosters: rostersFile, military: militaryFile },
      countries,
      {
        terrains: new Set(terrain.terrains.map((t) => t.id)),
        features: new Set(terrain.features.map((f) => f.id)),
      },
      new Set(provinces.provinces.filter((p) => p.kind === 'land').map((p) => p.terrain)),
      provinceRegions(provinces),
      FILES.countries,
      report,
    )
  }
  if (armiesFile && rostersFile && countries && scenario) {
    checkArmies(armiesFile, rostersFile, countries, scenario.owners, report)
  }
  if (shipsFile) checkShips(shipsFile, report)
  if (fleetsFile && countries && provinces && scenario) {
    checkFleets(
      fleetsFile,
      new Set(countries.map((c) => c.id)),
      new Set(provinces.provinces.filter((p) => p.kind === 'land').map((p) => p.id)),
      scenario.owners,
      report,
    )
  }
  if (claimsFile && countries && provinces) {
    checkClaims(claimsFile, new Set(countries.map((c) => c.id)), provinceRegions(provinces), report)
  }
  // Only once every event file has loaded, or a broken one would hide its events.
  if (dynastyFile && traitsFile && eventFiles.every((f) => f.file)) {
    checkDynastyEvents(dynastyFile, traitsFile, events, report)
  }
  // Land provinces as the rules see them, once the image has been traced (shore comes from it).
  const landRules =
    provinces && scenario && shapes
      ? (() => {
          const list = provinces.provinces
          const kindOf = (n: number) => list[n - 1]?.kind
          const waters = bodiesOfWater(
            list.map((p) => p.kind),
            shapes.traced.provinces.map((t) => t.neighbors),
          )
          return list.flatMap((p, i): ProvinceRules[] => {
            if (p.kind !== 'land') return []
            const traced = shapes.traced.provinces[i]!
            const shore = traced.neighbors.some((n) => kindOf(n) === 'sea')
            const touched = traced.neighbors.filter((n) => kindOf(n) === 'sea')
            return [
              {
                key: p.id,
                terrain: p.terrain,
                features: shore ? [...p.features, 'shore'] : p.features,
                region: p.region ?? '',
                neighbors: traced.neighbors
                  .filter((n) => kindOf(n) === 'land')
                  .map((n) => list[n - 1]!.id),
                waters: [...new Set(touched.map((n) => list[waters.get(n)! - 1]!.id))],
                seaZones: touched.map((n) => list[n - 1]!.id),
                luxury: p.luxury ?? null,
              },
            ]
          })
        })()
      : undefined
  // Sea zones as the rules see them: coastal when they touch land.
  const seaRules =
    provinces && shapes
      ? (() => {
          const list = provinces.provinces
          const kindOf = (n: number) => list[n - 1]?.kind
          const waters = bodiesOfWater(
            list.map((p) => p.kind),
            shapes.traced.provinces.map((t) => t.neighbors),
          )
          return list.flatMap((p, i): SeaZoneRules[] => {
            if (p.kind !== 'sea') return []
            const traced = shapes.traced.provinces[i]!
            const touches = traced.neighbors
              .filter((n) => kindOf(n) === 'land')
              .map((n) => list[n - 1]!.id)
            return [
              {
                key: p.id,
                kind: touches.length > 0 ? 'coastal' : 'deep',
                neighbors: traced.neighbors
                  .filter((n) => kindOf(n) === 'sea')
                  .map((n) => list[n - 1]!.id),
                touches,
                water: list[waters.get(i + 1)! - 1]!.id,
              },
            ]
          })
        })()
      : []
  if (scenario && provinces) {
    checkScenarioEconomy(
      FILES.scenario,
      scenario,
      provinces.provinces,
      landRules,
      buildingRules,
      report,
    )
  }
  if (topics && !sources.some((s) => s.id === topics.start)) {
    report(FILES.topics, 'start', `no article "${topics.start}"`)
  }

  // Every key the data needs must exist in English. Skipped when the English files themselves are broken,
  // so one YAML mistake doesn't bury the real problem under a list of "missing" keys.
  if (english.problems.length === 0) {
    const needed = [
      'date.format',
      ...(calendar?.months.map((m) => `calendar.month.${m.id}`) ?? []),
      ...(countries?.map((c) => `country.${c.id}.name`) ?? []),
      ...(provinces?.provinces.map((p) => `province.${p.id}.name`) ?? []),
      ...(topics?.topics.map((t) => `wiki.topic.${t.id}`) ?? []),
      ...(terrain?.terrains.map((t) => `terrain.${t.id}.name`) ?? []),
      ...(terrain?.features.map((f) => `feature.${f.id}.name`) ?? []),
      ...(regions?.regions.map((r) => `region.${r.id}.name`) ?? []),
      ...(buildingsFile?.buildings.flatMap((b) =>
        ['name', 'effect', 'where'].map((part) => `building.${b.id}.${part}`),
      ) ?? []),
      ...(economyFile?.harvests.map((h) => `harvest.${h.id}.name`) ?? []),
      ...(governmentFile?.taxLevels.map((l) => `taxLevel.${l.id}.name`) ?? []),
      ...(advisorsFile?.types.flatMap((t) =>
        ['name', 'bonus'].map((part) => `advisor.${t.id}.${part}`),
      ) ?? []),
      ...(advisorsFile?.names.given.map((id) => `advisorName.given.${id}`) ?? []),
      ...(advisorsFile?.names.family.map((id) => `advisorName.family.${id}`) ?? []),
      ...eventTextKeys(events, decisionsFile, tasksFile),
      ...dynastyTextKeys(traitsFile, dynastyFile, dynastiesFile),
      ...diplomacyTextKeys(),
      ...tradeTextKeys(),
      ...luxuryTextKeys(luxuriesFile),
      ...militaryTextKeys(unitsFile, rostersFile),
      ...researchTextKeys(researchFile),
      ...heritageTextKeys(heritageFile),
      ...factionTextKeys(factionsFile),
      ...(difficultyFile?.levels.map((l) => `difficulty.${l.id}.name`) ?? []),
    ]
    for (const key of needed) {
      if (!english.table.has(key)) report(ENGLISH, key, 'missing')
    }
  }

  if (problems.length > 0 || !pack || !calendar || !speeds || !countries || !provinces) {
    return { ok: false, problems }
  }
  if (!scenario || !topics || !terrain || !regions || !luxuriesFile || !image || !shapes) {
    return { ok: false, problems }
  }
  if (!economyFile || !buildingRules || !governmentFile || !advisorsFile || !landRules) {
    return { ok: false, problems }
  }
  if (!eventsConfig || !decisionsFile || !tasksFile) return { ok: false, problems }
  if (!traitsFile || !dynastyFile || !dynastiesFile) return { ok: false, problems }
  if (!diplomacyFile || !relationsFile || !tradeFile) return { ok: false, problems }
  if (!unitsFile || !rostersFile || !militaryFile || !armiesFile || !claimsFile) {
    return { ok: false, problems }
  }
  if (!shipsFile || !navyFile || !fleetsFile) return { ok: false, problems }
  if (!researchFile || !researchStart || !heritageFile) return { ok: false, problems }
  if (!factionsFile || !aiFile || !difficultyFile) return { ok: false, problems }

  const text = createText(english.table, { onMissing: options.onMissingText })
  const locales = new Map<string, Locale>([['en', { text, sources }]])
  for (const [id, other] of others) {
    const byId = new Map(sources.map((a) => [a.id, a]))
    for (const article of other.sources) if (byId.has(article.id)) byId.set(article.id, article)
    locales.set(id, {
      text: createText(new Map([...english.table, ...other.table]), {
        language: id,
        onMissing: options.onMissingText,
      }),
      sources: [...byId.values()],
    })
  }
  const languages = [...locales].map(([id, locale]) => ({
    id,
    name: locale.text.t('language.name'),
  }))
  const number = new Map(provinces.provinces.map((p, i) => [p.id, i + 1]))
  const seaNumbers = new Set(
    provinces.provinces.flatMap((p, i) => (p.kind === 'sea' ? [i + 1] : [])),
  )
  const mapProvinces: Province[] = provinces.provinces.map((p, i) => {
    const traced = shapes.traced.provinces[i]!
    const shore = p.kind === 'land' && traced.neighbors.some((n) => seaNumbers.has(n))
    const largest = traced.pieces.reduce((a, b) => (ringArea(b.outer) > ringArea(a.outer) ? b : a))
    const center = ringCentroid(largest.outer)
    return {
      id: i + 1,
      key: p.id,
      name: text.t(`province.${p.id}.name`),
      kind: p.kind,
      terrain: p.terrain,
      features: shore ? [...p.features, 'shore'] : p.features,
      region: p.region,
      luxury: p.luxury ?? null,
      owner: Object.hasOwn(scenario.owners, p.id) ? scenario.owners[p.id]! : null,
      pieces: traced.pieces,
      neighbors: traced.neighbors,
      center: [center.x, center.y],
    }
  })
  const mapCountries: Country[] = countries.map((c) => ({
    id: c.id,
    name: text.t(`country.${c.id}.name`),
    color: c.color,
    playable: c.playable,
    stars: Object.hasOwn(scenario.stars, c.id) ? scenario.stars[c.id]! : null,
    capital: Object.hasOwn(scenario.capitals, c.id)
      ? (number.get(scenario.capitals[c.id]!) ?? null)
      : null,
  }))

  return {
    ok: true,
    content: {
      pack,
      rules: {
        calendar: { months: calendar.months },
        startDate: scenario.startDate,
        difficulty: {
          levels: difficultyFile.levels.map((l) => ({
            id: l.id,
            production: percent(l.productionPercent),
          })),
          default: difficultyFile.default,
          start: {
            smallProvinces: difficultyFile.start.smallProvinces,
            unfriendlyBelow: difficultyFile.start.unfriendlyBelow,
            strongerTimes: fixed(difficultyFile.start.strongerTimes),
            foodSurplus: percent(difficultyFile.start.foodSurplusPercent),
            names: difficultyFile.start.names,
          },
        },
        provinces: landRules,
        seas: seaRules,
        countries: countries.map((c) => c.id),
        farming: toFarming(terrain),
        economy: toEconomyRules(economyFile),
        buildings: buildingRules.buildings,
        infrastructure: buildingRules.infrastructure,
        construction: buildingRules.construction,
        government: toGovernmentRules(governmentFile),
        advisors: toAdvisorRules(advisorsFile),
        events: toEventRules(eventsConfig, events, toTasks(tasksFile)),
        decisions: toDecisions(decisionsFile),
        dynasty: toDynastyRules(dynastyFile, traitsFile, countries),
        diplomacy: toDiplomacyRules(diplomacyFile),
        trade: toTradeRules(tradeFile),
        luxuries: toLuxuryRules(luxuriesFile),
        military: toMilitaryRules(
          { units: unitsFile, rosters: rostersFile, military: militaryFile },
          countries,
        ),
        navy: toNavyRules({ ships: shipsFile, navy: navyFile }),
        research: toResearchRules(researchFile, {
          buildings: buildingRules.buildings,
          units: unitsFile.units.map((u) => u.id),
        }),
        factions: toFactionRules(factionsFile, countries, scenario.meters),
        heritage: toHeritageRules(heritageFile),
        world: toWorldRules(aiFile),
        ai: toAiRules(aiFile),
        start: {
          owners: scenario.owners,
          capitals: scenario.capitals,
          population: scenario.population,
          slaves: toSlaveShares(scenario.slaves),
          infrastructure: scenario.infrastructure,
          buildings: scenario.buildings,
          dynasties: toStartDynasties(dynastiesFile),
          relations: toStartRelations(
            relationsFile,
            countries.map((c) => c.id),
          ),
          armies: armiesFile.armies,
          fleets: toStartFleets(fleetsFile),
          claims: claimsFile.historical,
          research: toStartResearch(researchStart),
          colonialLanes: scenario.colonialLanes,
        },
      },
      speeds: speeds.daysPerSecond,
      map: {
        width: image.width,
        height: image.height,
        capitalProvinceId: number.get(scenario.capitals[scenario.defaultCountry]!)!,
        countries: mapCountries,
        provinces: mapProvinces,
        terrains: terrain.terrains.map(({ id, color }) => ({ id, color })),
        regions: regions.regions.map((r) => ({ id: r.id, name: text.t(`region.${r.id}.name`) })),
        features: terrain.features.map((f) => f.id),
        luxuries: luxuriesFile.kinds.map((k) => ({
          id: k.id,
          name: text.t(`luxury.${k.id}.name`),
          color: k.color,
        })),
        borders: shapes.traced.borders,
        grid: shapes.labels,
      },
      defaultCountry: scenario.defaultCountry,
      text,
      wiki: {
        sources,
        topics: topics.topics.map((t) => ({ id: t.id, title: text.t(`wiki.topic.${t.id}`) })),
        start: topics.start,
      },
      language: 'en',
      languages,
      locales,
    },
  }
}

/**
 * The same content in another language: its text and wiki, and the names written into the map and the wiki's
 * topics. The rules and the map's shapes are the same objects, so a game in progress plays on untouched. A
 * language the pack doesn't have gives the content back as it is.
 */
export function contentInLanguage(content: GameContent, language: string): GameContent {
  const locale = content.locales.get(language)
  if (language === content.language || locale === undefined) return content
  const { t } = locale.text
  const { map, wiki } = content
  return {
    ...content,
    language,
    text: locale.text,
    map: {
      ...map,
      provinces: map.provinces.map((p) => ({ ...p, name: t(`province.${p.key}.name`) })),
      countries: map.countries.map((c) => ({ ...c, name: t(`country.${c.id}.name`) })),
      regions: map.regions.map((r) => ({ ...r, name: t(`region.${r.id}.name`) })),
      luxuries: map.luxuries.map((l) => ({ ...l, name: t(`luxury.${l.id}.name`) })),
    },
    wiki: {
      ...wiki,
      sources: locale.sources,
      topics: wiki.topics.map((topic) => ({ ...topic, title: t(`wiki.topic.${topic.id}`) })),
    },
  }
}

/**
 * Each sea zone's body of water: sea zones joined through sea neighbours, each body named by its first sea
 * zone's number in map order. `kinds` and `neighbors` are by map position; numbers count from 1.
 */
function bodiesOfWater(
  kinds: readonly string[],
  neighbors: readonly (readonly number[])[],
): Map<number, number> {
  const body = new Map<number, number>()
  kinds.forEach((kind, i) => {
    const start = i + 1
    if (kind !== 'sea' || body.has(start)) return
    body.set(start, start)
    const stack = [start]
    while (stack.length > 0) {
      for (const n of neighbors[stack.pop()! - 1] ?? []) {
        if (kinds[n - 1] === 'sea' && !body.has(n)) {
          body.set(n, start)
          stack.push(n)
        }
      }
    }
  })
  return body
}

/** The regions some province is in. */
function provinceRegions(provinces: {
  provinces: readonly { region?: string | null }[]
}): Set<string> {
  const regions = new Set<string>()
  for (const p of provinces.provinces) if (p.region) regions.add(p.region)
  return regions
}
