import { EMPTY_STAFF, type Staff } from './classes'
// Small hand-made rules and state helpers for the sim's tests. Only tests import this file.
import { fromDayNumber, type Calendar } from './calendar'
import {
  CLASS_IDS,
  type BuildingEffects,
  type BuildingRules,
  type ClassId,
  type JobClass,
  type ProvinceRules,
  type StockId,
} from './economy-rules'
import type {
  Construction,
  CountryState,
  Ledger,
  Modifier,
  PendingEvent,
  ProvinceState,
  DayFlows,
} from './economy-state'
import { fullyStaffed } from './economy-state'
import type { Treaty } from './diplomacy'
import { pairKey, type DiplomacyRules } from './diplomacy-rules'
import type { DynastyRules } from './dynasty-rules'
import { bonusesOf } from './research'
import type { ResearchCategory, ResearchProject, ResearchRules } from './research-rules'
import type { StockGood, TradeGood, TradeRules } from './trade-rules'
import type { MilitaryRules, UnitRules } from './military-rules'
import { shipOf, type NavyRules, type ShipType } from './navy-rules'
import { maxFleetMorale, type Fleet } from './navy'
import type { Dynasty } from './dynasty'
import { fixed, mul, ONE, percent, type Fixed } from './fixed'
import { emptyFactionRules, type GreatRevoltRules, type MeterRules } from './faction-rules'
import { emptyHeritageRules, type HeritageEffect } from './heritage-rules'
import { EMPTY_MONTH, type MiddlemanRoute } from './trade'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { addModifier } from './modifiers'
import type { AiProfile, AiRules, AiWeights, Temperament } from './ai-rules'
import { armySoldiers, maxMorale, type Army, type Battle } from './military'

const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
export const TEST_CALENDAR: Calendar = {
  months: LENGTHS.map((days, i) => ({ id: `m${i + 1}`, days })),
}

const NONE: BuildingEffects = {
  taxBonus: 0,
  corruptionCut: 0,
  foodBonus: 0,
  foodPerDay: 0,
  mineralsBonus: 0,
  mineralsPerDay: 0,
  coalPerDay: 0,
  luxuriesPerDay: 0,
  localStability: 0,
  researchPerDay: 0,
  workshop: null,
  guild: null,
  merchants: 0,
  tariffBonus: 0,
  growthBonus: 0,
  port: false,
  shipyard: false,
  militaryPort: false,
  trainingCut: { infantry: 0, cavalry: 0 },
  fortress: null,
  hiringBonus: 0,
  marketShare: 0,
  plagueCut: 0,
  growth: 0,
}

function building(
  id: string,
  options: {
    where?: Partial<BuildingRules['where']>
    stackable?: boolean
    effects: Partial<BuildingEffects>
    inTerrain?: Record<string, Partial<BuildingEffects>>
    cost: [gold: number, goods: number, days: number]
    upkeep?: number
    /** None by default: the test world's buildings need no staff unless a test gives them jobs. */
    jobs?: Partial<Record<JobClass, number>>
  },
): BuildingRules {
  return {
    id,
    where: {
      capital: false,
      features: [],
      anyFeatures: [],
      notTerrains: [],
      notFeatures: [],
      ...options.where,
    },
    stackable: options.stackable ?? false,
    jobs: { lowWage: 0, middle: 0, elites: 0, ...options.jobs },
    effects: { ...NONE, ...options.effects },
    inTerrain: options.inTerrain ?? {},
    cost: { gold: fixed(options.cost[0]), goods: fixed(options.cost[1]), days: options.cost[2] },
    upkeepPerMonth: fixed(options.upkeep ?? 0),
  }
}

/** The base game's thirteen buildings, with the spec's numbers. */
export const TEST_BUILDINGS: readonly BuildingRules[] = [
  building('royal_palace', {
    where: { capital: true },
    effects: { taxBonus: percent(20), corruptionCut: percent(50), researchPerDay: fixed(2) },
    cost: [200, 100, 365],
  }),
  building('tax_office', {
    effects: { taxBonus: percent(20), corruptionCut: percent(10) },
    cost: [100, 50, 180],
    upkeep: 0.5,
  }),
  building('farm', {
    where: { notTerrains: ['desert'], notFeatures: ['shore'] },
    stackable: true,
    effects: { foodBonus: percent(50) },
    inTerrain: { mountains: { foodBonus: percent(30) } },
    cost: [50, 40, 120],
  }),
  building('irrigation', {
    where: { features: ['river'] },
    effects: { foodBonus: percent(50) },
    cost: [80, 60, 180],
  }),
  building('fishing_port', {
    where: { features: ['shore'] },
    effects: { foodPerDay: fixed(5), foodBonus: percent(30) },
    cost: [60, 40, 120],
  }),
  building('mine', {
    where: { anyFeatures: ['minerals', 'coal'] },
    stackable: true,
    effects: { mineralsPerDay: fixed(5), mineralsBonus: percent(50), coalPerDay: fixed(1) },
    inTerrain: { mountains: { mineralsBonus: percent(70) } },
    cost: [60, 40, 150],
  }),
  building('workshop', {
    stackable: true,
    effects: {
      workshop: { mineralsPerDay: fixed(5), goodsPerDay: fixed(5), equipmentPerDay: fixed(5) },
    },
    cost: [80, 60, 180],
  }),
  building('artisan_guild', {
    stackable: true,
    effects: {
      luxuriesPerDay: fixed(5),
      guild: { mineralsPerDay: fixed(5), luxuriesPerDay: fixed(5) },
    },
    cost: [100, 60, 240],
  }),
  building('university', {
    effects: { researchPerDay: fixed(5) },
    cost: [150, 75, 365],
    upkeep: 0.5,
  }),
  building('patrol_office', {
    effects: { localStability: fixed(20) },
    cost: [80, 40, 180],
    upkeep: 0.5,
  }),
  building('merchant_guild', {
    where: { capital: true },
    effects: { merchants: 2, tariffBonus: percent(20), growthBonus: percent(20) },
    cost: [100, 50, 180],
    upkeep: 0.5,
  }),
  building('trading_port', {
    where: { features: ['shore'] },
    effects: { merchants: 1, port: true },
    cost: [80, 40, 150],
    upkeep: 0.5,
  }),
  building('shipyard', {
    where: { features: ['shore'] },
    effects: { shipyard: true },
    cost: [100, 50, 180],
  }),
  building('military_port', {
    where: { features: ['shore'] },
    effects: { militaryPort: true },
    cost: [120, 60, 240],
    upkeep: 1,
  }),
  building('barrack', {
    effects: { trainingCut: { infantry: percent(20), cavalry: 0 } },
    cost: [60, 30, 120],
    upkeep: 0.5,
  }),
  building('stable', {
    effects: { trainingCut: { infantry: 0, cavalry: percent(20) } },
    cost: [60, 30, 120],
    upkeep: 0.5,
  }),
  building('fortress', {
    effects: { fortress: { defense: percent(20) } },
    cost: [150, 60, 360],
    upkeep: 2,
  }),
]

const shipTerrain = (attack = 0, defense = 0) => ({
  attack: percent(attack),
  defense: percent(defense),
})

/** A line's levels as projects: level I 6,000, each next 50% more, each needing the one before. */
function researchLine(
  id: string,
  category: ResearchCategory,
  levels: number,
  stat: string,
  amount: number,
): ResearchProject[] {
  return Array.from({ length: levels }, (_, i) => ({
    id: `${id}_${i + 1}`,
    category,
    line: id,
    level: i + 1,
    cost: fixed(6000 * 1.5 ** i),
    effects: [{ kind: 'stat' as const, stat, amount: percent(amount) }],
    requires: i === 0 ? [] : [`${id}_${i}`],
    countries: null,
  }))
}

/** A small tree: two Production lines, a Government and a Military line, the law, a follow-on and a southern secret. */
export const TEST_RESEARCH_RULES: ResearchRules = {
  projects: [
    ...researchLine('crop_rotation', 'production', 3, 'building.farm.efficiency', 10),
    ...researchLine('deep_mining', 'production', 1, 'building.mine.efficiency', 10),
    ...researchLine('bureaucracy', 'government', 3, 'building.tax_office.efficiency', 10),
    ...researchLine('drill', 'military', 1, 'army.attack', 5),
    {
      id: 'revision_of_succession_law',
      category: 'government',
      line: null,
      level: 1,
      cost: fixed(9000),
      effects: [{ kind: 'unlock', unlock: 'heir.daughter' }],
      requires: [],
      countries: null,
    },
    {
      id: 'galleons',
      category: 'military',
      line: null,
      level: 1,
      cost: fixed(15000),
      effects: [{ kind: 'unlock', unlock: 'ship.galleon' }],
      requires: [],
      countries: null,
    },
    {
      id: 'irrigation_works',
      category: 'production',
      line: null,
      level: 1,
      cost: fixed(13500),
      effects: [{ kind: 'stat', stat: 'building.irrigation.efficiency', amount: percent(25) }],
      requires: ['crop_rotation_3'],
      countries: null,
    },
    {
      id: 'secret_rig',
      category: 'production',
      line: null,
      level: 1,
      cost: fixed(6000),
      effects: [{ kind: 'stat', stat: 'shipyard.speed', amount: percent(10) }],
      requires: [],
      countries: ['south'],
    },
  ],
  caps: {},
  boost: percent(50),
  goldPerBoostedPoint: fixed(0.1),
  furtherUniversity: percent(80),
}

/** The base game's ships and navy values. */
export const TEST_NAVY_RULES: NavyRules = {
  ships: [
    {
      id: 'caravel',
      attack: fixed(3),
      defense: fixed(3),
      hull: fixed(20),
      speed: 8,
      morale: fixed(2),
      cost: { gold: fixed(20), goods: fixed(10), days: 90 },
      crew: fixed(100),
      equipment: fixed(5),
      upkeep: { gold: fixed(0.5), food: fixed(0.2) },
      cargoUpkeep: fixed(0.1),
      cargo: 1,
      terrain: { coastal: shipTerrain(), deep: shipTerrain() },
      deepWater: true,
      attackBonus: 0,
      unlock: null,
    },
    {
      id: 'carrack',
      attack: fixed(8),
      defense: fixed(6),
      hull: fixed(50),
      speed: 5,
      morale: fixed(3),
      cost: { gold: fixed(60), goods: fixed(30), days: 180 },
      crew: fixed(250),
      equipment: fixed(15),
      upkeep: { gold: fixed(1.5), food: fixed(0.5) },
      cargoUpkeep: fixed(0.3),
      cargo: 2,
      terrain: { coastal: shipTerrain(), deep: shipTerrain(10, 10) },
      deepWater: true,
      attackBonus: 0,
      unlock: null,
    },
    {
      id: 'galley',
      attack: fixed(5),
      defense: fixed(3),
      hull: fixed(25),
      speed: 7,
      morale: fixed(2),
      cost: { gold: fixed(15), goods: fixed(8), days: 60 },
      crew: fixed(200),
      equipment: fixed(5),
      upkeep: { gold: fixed(0.4), food: fixed(0.3) },
      cargoUpkeep: null,
      cargo: 0,
      terrain: { coastal: shipTerrain(50), deep: shipTerrain() },
      deepWater: false,
      attackBonus: 0,
      unlock: null,
    },
    {
      id: 'galleon',
      attack: fixed(8),
      defense: fixed(4),
      hull: fixed(35),
      speed: 6,
      morale: fixed(3),
      cost: { gold: fixed(40), goods: fixed(20), days: 120 },
      crew: fixed(200),
      equipment: fixed(10),
      upkeep: { gold: fixed(1), food: fixed(0.4) },
      cargoUpkeep: fixed(0.2),
      cargo: 1,
      terrain: { coastal: shipTerrain(), deep: shipTerrain() },
      deepWater: true,
      attackBonus: percent(100),
      unlock: 'ship.galleon',
    },
  ],
  carrackRule: { extraDamage: percent(50) },
  movement: 50,
  range: { days: 60, penalty: percent(50) },
  repair: { perMonth: percent(10) },
  moraleRecovery: { port: percent(10), sea: percent(5) },
  refitDays: 30,
  cargoPerGold: fixed(5),
  startingCargo: { caravel: 4, carrack: 0 },
  portCapacity: 25,
  admirals: {
    candidates: 3,
    ageMin: 20,
    ageMax: 35,
    salaryPerPoint: fixed(0.5),
    bonusPerPoint: percent(10),
  },
  operations: { patrolStay: 10, raidShare: percent(20) },
  pirates: {
    spawnBelow: fixed(50),
    spawnChance: percent(5),
    zonesPerFleet: 10,
    sizes: [2, 2, 3, 3, 4, 4],
    ships: { coastal: 'galley', deep: 'caravel' },
    morale: fixed(1.5),
    months: 6,
    sinkEveryDays: 7,
    shipsPerSinking: 2,
  },
  landings: {
    soldiersPerCargo: fixed(1000),
    daysPerZone: 7,
    sinkPerShip: 1,
    penalty: -percent(50),
    supportedPenalty: -percent(20),
    supportDominance: fixed(75),
  },
  dominance: { gain: fixed(5), loss: fixed(2), hostileLoss: fixed(5) },
  battle: {
    damage: percent(3),
    sunkWithinDays: 2,
    sunkBelowShare: percent(10),
    moraleDrain: fixed(1),
    admiralCaptured: percent(50),
  },
}

const province = (
  key: string,
  p: Omit<ProvinceRules, 'key' | 'neighbors' | 'waters' | 'seaZones' | 'luxury'> &
    Partial<Pick<ProvinceRules, 'neighbors' | 'waters' | 'seaZones' | 'luxury'>>,
): ProvinceRules => ({ key, neighbors: [], waters: [], seaZones: [], luxury: null, ...p })

/**
 * Two countries and five land provinces: north holds a (plains capital), b (hills with minerals) and
 * e (a cold shore on the north sea); south holds c (a desert capital); d (plains) is unowned.
 * Land neighbours: a–b, b–e, a–d, d–c, so north reaches south overland through d.
 */
export function testRules(): GameRules {
  return {
    calendar: TEST_CALENDAR,
    startDate: { year: 149, month: 1, day: 1 },
    difficulty: {
      levels: [
        { id: 'novice', production: percent(20) },
        { id: 'apprentice', production: percent(10) },
        { id: 'journeyman', production: 0 },
        { id: 'expert', production: percent(-10) },
        { id: 'master', production: percent(-20) },
      ],
      default: 'journeyman',
      start: {
        smallProvinces: 1,
        unfriendlyBelow: 40,
        strongerTimes: fixed(2),
        foodSurplus: percent(110),
        names: 3,
      },
    },
    provinces: [
      province('a', {
        terrain: 'plains',
        features: [],
        region: 'west',
        neighbors: ['b', 'd'],
      }),
      province('b', {
        terrain: 'hills',
        features: ['minerals'],
        region: 'west',
        neighbors: ['a', 'e'],
      }),
      province('e', {
        terrain: 'plains',
        features: ['shore', 'cold'],
        region: 'west',
        neighbors: ['b'],
        waters: ['north_sea'],
        seaZones: ['north_sea'],
      }),
      province('c', {
        terrain: 'desert',
        features: [],
        region: 'east',
        neighbors: ['d'],
        // It touches the south sea, but takes no shore: the economy tests' numbers stay as they were.
        seaZones: ['south_sea'],
      }),
      province('d', {
        terrain: 'plains',
        features: [],
        region: 'east',
        neighbors: ['a', 'c'],
      }),
    ],
    // One body of water: a coastal zone off e, a deep one, and a coastal zone off c.
    seas: [
      {
        key: 'north_sea',
        kind: 'coastal',
        neighbors: ['north_deep'],
        touches: ['e'],
        water: 'north_sea',
      },
      {
        key: 'north_deep',
        kind: 'deep',
        neighbors: ['north_sea', 'south_sea'],
        touches: [],
        water: 'north_sea',
      },
      {
        key: 'south_sea',
        kind: 'coastal',
        neighbors: ['north_deep'],
        touches: ['c'],
        water: 'north_sea',
      },
    ],
    countries: ['north', 'south'],
    farming: {
      plains: 0,
      hills: percent(-15),
      forest: percent(-30),
      mountains: percent(-30),
      desert: percent(-100),
      jungle: percent(-40),
      marsh: percent(-20),
      river: percent(50),
      shore: percent(-30),
      cold: percent(-30),
      tropical: percent(40),
      minerals: 0,
    },
    economy: {
      corruption: { base: percent(20), cutPerInfrastructure: percent(10), max: percent(90) },
      food: {
        base: fixed(2),
        perInfrastructure: fixed(1),
        eatenPerPopulation: 50_000,
        storeDays: 180,
      },
      harvests: [
        { id: 'bountiful', bonus: percent(20), chance: 20 },
        { id: 'normal', bonus: 0, chance: 65 },
        { id: 'poor', bonus: percent(-20), chance: 15 },
      ],
      minerals: { perInfrastructure: fixed(1) },
      goods: { perInfrastructure: fixed(1) },
      population: {
        growth: percent(1),
        surplusBonus: percent(0.5),
        moveAway: percent(2),
        deaths: percent(2),
      },
      start: {
        gold: fixed(100),
        goods: fixed(100),
        minerals: 0,
        equipment: 0,
        equipmentUpkeepMonths: 0,
        foodDays: 90,
      },
      classes: {
        noblesShare: percent(3),
        perPopulation: 1000,
        // Today's flat 0.02 for everyone and the masters' 80% of it for slaves, so the test world's taxes stay
        // as they were before classes; class tests set their own rates.
        tax: {
          slaves: fixed(0.016),
          serfs: fixed(0.02),
          lowWage: fixed(0.02),
          middle: fixed(0.02),
          elites: fixed(0.02),
          nobles: fixed(0.02),
        },
        hiring: { lowWage: percent(25), middle: percent(10), elites: percent(5) },
        // No goods, so tests keep their goods stocks; luxuries close to today's 0.01 per 1,000 free people,
        // as nobles are 3% of them. Needs tests set their own (`withNeeds`).
        needs: {
          goods: { slaves: 0, serfs: 0, lowWage: 0, middle: 0, elites: 0, nobles: 0 },
          luxuries: {
            slaves: 0,
            serfs: 0,
            lowWage: 0,
            middle: fixed(0.1),
            elites: fixed(0.2),
            nobles: fixed(0.33),
          },
        },
      },
      market: { goldShare: percent(20), goodsValue: fixed(2.7), luxuriesValue: fixed(0.025) },
    },
    buildings: TEST_BUILDINGS,
    infrastructure: {
      baseSlots: 4,
      maxLevel: 5,
      goldPerLevel: fixed(50),
      goodsPerLevel: fixed(20),
      days: 180,
    },
    construction: { goodsPerSpeed: fixed(10) },
    government: {
      taxLevels: [
        { id: 'very_low', tax: percent(-40), stability: fixed(20) },
        { id: 'low', tax: percent(-20), stability: fixed(10) },
        { id: 'moderate', tax: 0, stability: 0 },
        { id: 'high', tax: percent(20), stability: fixed(-10) },
        { id: 'very_high', tax: percent(40), stability: fixed(-20) },
      ],
      startTaxLevel: 'moderate',
      stability: {
        base: fixed(50),
        movePerMonth: fixed(2),
        negativeTreasury: fixed(-10),
        harvests: { bountiful: fixed(5), poor: fixed(-5) },
        effectPerPoint: percent(0.4),
      },
      local: { foodShortfall: fixed(-20) },
      revolt: { threshold: fixed(30), riskPerPoint: percent(0.5) },
      contentment: { happy: fixed(10), unhappy: fixed(-20), happyTax: percent(10) },
      manpower: {
        base: percent(5),
        perPoint: percent(0.1),
        min: percent(1),
        max: percent(10),
        refillMonths: 120,
      },
    },
    advisors: {
      types: [
        {
          id: 'interior',
          stabilityPerStat: fixed(2),
          taxPerStat: 0,
          corruptionCutPerStat: 0,
          powerPerStat: 0,
          tradePerStat: 0,
        },
        {
          id: 'treasury',
          stabilityPerStat: 0,
          taxPerStat: percent(2),
          corruptionCutPerStat: 0,
          powerPerStat: 0,
          tradePerStat: 0,
        },
        {
          id: 'justice',
          stabilityPerStat: 0,
          taxPerStat: 0,
          corruptionCutPerStat: percent(4),
          powerPerStat: 0,
          tradePerStat: 0,
        },
      ],
      candidatesPerType: 3,
      statChances: [30, 30, 20, 15, 5],
      salaryPerStat: fixed(1),
      names: { given: ['aldo', 'mira', 'teodor'], family: ['venn', 'harrow', 'pell'] },
    },
    events: {
      // Events never fire in tests unless a test sets its own rate.
      oneInDays: 1_000_000_000,
      rolls: {},
      minMonthOfTax: fixed(10),
      revolt: { localStability: fixed(-20), months: 6 },
      spreadDelayDays: 30,
      tasks: [],
      events: [
        {
          id: 'test_country',
          scope: 'country',
          who: null,
          conditions: [],
          weight: 1,
          cooldownMonths: 12,
          defaultOption: 'free',
          options: [
            { id: 'free', effects: [] },
            {
              id: 'pay',
              effects: [
                { kind: 'gold', months: fixed(-1) },
                {
                  kind: 'gamble',
                  outcomes: [
                    {
                      id: 'calm',
                      chance: percent(50),
                      effects: [{ kind: 'stability', points: fixed(3) }],
                    },
                    { id: 'rising', chance: percent(50), effects: [{ kind: 'revolt' }] },
                  ],
                },
              ],
            },
          ],
        },
        {
          id: 'test_province',
          scope: 'province',
          who: null,
          conditions: [],
          weight: 1,
          cooldownMonths: 12,
          defaultOption: 'ignore',
          options: [
            { id: 'help', effects: [{ kind: 'food', days: -30, of: 'province' }] },
            {
              id: 'ignore',
              effects: [
                { kind: 'population', share: percent(-3) },
                { kind: 'stability', points: fixed(-5) },
              ],
            },
          ],
        },
        // The dynasty's events: weight 0, so only the dynasty rules fire them.
        {
          id: 'marriage_offer',
          scope: 'country',
          who: null,
          conditions: [],
          weight: 0,
          cooldownMonths: 0,
          defaultOption: 'wealthy',
          options: [
            {
              id: 'wealthy',
              effects: [
                { kind: 'marry', match: 0 },
                { kind: 'gold', months: fixed(2) },
              ],
            },
            {
              id: 'loved',
              effects: [
                { kind: 'marry', match: 1 },
                { kind: 'stability', points: fixed(5) },
              ],
            },
            { id: 'not_yet', effects: [] },
          ],
        },
        {
          id: 'nature_shows',
          scope: 'country',
          who: null,
          conditions: [],
          weight: 0,
          cooldownMonths: 0,
          defaultOption: 'accept',
          options: [
            { id: 'accept', effects: [] },
            { id: 'monastery', effects: [{ kind: 'plot', plot: 'monastery' }] },
            { id: 'accident', effects: [{ kind: 'plot', plot: 'accident' }] },
          ],
        },
      ],
    },
    decisions: [
      {
        id: 'royal_festival',
        who: null,
        conditions: [],
        cooldownMonths: 60,
        effects: [
          { kind: 'gold', months: fixed(-3) },
          {
            kind: 'modifier',
            modifier: 'stabilityTarget',
            amount: fixed(10),
            months: 12,
            on: 'country',
          },
        ],
      },
    ],
    dynasty: TEST_DYNASTY_RULES,
    diplomacy: TEST_DIPLOMACY_RULES,
    trade: TEST_TRADE_RULES,
    luxuries: { guildPerDay: fixed(15), kinds: ['spices', 'furs'] },
    military: TEST_MILITARY_RULES,
    navy: TEST_NAVY_RULES,
    research: TEST_RESEARCH_RULES,
    heritage: emptyHeritageRules(),
    factions: {
      ...emptyFactionRules(),
      slaves: {
        factions: [],
        labor: percent(50),
        conquest: [],
        stability: [],
      },
    },
    world: { logEntries: 500 },
    ai: TEST_AI_RULES,
    start: {
      owners: { a: 'north', b: 'north', e: 'north', c: 'south' },
      capitals: { north: 'a', south: 'c' },
      population: { a: 150_000, b: 100_000, e: 105_000, c: 20_000, d: 150_000 },
      slaves: {},
      infrastructure: { a: 5, c: 5 },
      buildings: { a: ['royal_palace'], c: ['royal_palace'] },
      dynasties: {
        north: {
          house: 'testhouse',
          ruler: { given: 'anna', sex: 'female', age: 40, regnal: 2, trait: 'reserved' },
          spouse: { given: 'bert', age: 42 },
          children: [
            { given: 'carl', sex: 'male', age: 15 },
            { given: 'dora', sex: 'female', age: 12 },
            { given: 'emil', sex: 'male', age: 8 },
          ],
        },
      },
      relations: {
        value: { [pairKey('north', 'south')]: fixed(50) },
        attitude: { [pairKey('north', 'south')]: 'neutral' },
        federation: [],
      },
      armies: [],
      fleets: [],
      claims: [],
      research: {},
      colonialLanes: [],
    },
  }
}

const NO_TERRAIN = {}
const NO_AUXILIARY = { attack: 0, mobility: 0, food: 0 }

/** A unit of the test rosters: class stats as the base pack's, no matchups, terrain or contract. */
function testUnit(
  id: string,
  cls: UnitRules['class'],
  tags: string[],
  stats: [attack: number, defense: number, mobility: number, morale: number],
  costs: [gold: number, equipment: number, upkeep: number, trainDays: number],
  extra: Partial<UnitRules> = {},
): UnitRules {
  return {
    id,
    class: cls,
    tags,
    attack: fixed(stats[0]),
    defense: fixed(stats[1]),
    mobility: fixed(stats[2]),
    morale: fixed(stats[3]),
    gold: fixed(costs[0]),
    equipment: fixed(costs[1]),
    upkeepPerMonth: fixed(costs[2]),
    equipmentUpkeepPerMonth: fixed(costs[1]),
    trainDays: costs[3],
    elite: cls === 'heavyInfantry' || cls === 'heavyCavalry',
    strongAgainst: [],
    weakAgainst: [],
    terrain: NO_TERRAIN,
    auxiliary: NO_AUXILIARY,
    mercenary: null,
    needsRouteWithRoster: null,
    landsFreely: false,
    fromSlaves: false,
    gate: null,
    onRecruit: null,
    shape: null,
    home: [],
    ...extra,
  }
}

/**
 * Rosters `test` (levy, spear, knight, archer, engineer, sellsword the mercenary) and `other` (levy, and
 * siege, which needs an active route with a country of roster `test`). Every test country recruits
 * `test` except `east`, on `other`.
 */
export const TEST_MILITARY_RULES: MilitaryRules = {
  units: [
    testUnit('levy', 'base', ['infantry', 'base'], [2, 2, 4, 1], [10, 0, 0.2, 30]),
    testUnit(
      'spear',
      'lightInfantry',
      ['infantry', 'light_infantry'],
      [6, 4, 5, 2],
      [20, 0, 0.5, 90],
      {
        strongAgainst: ['cavalry'],
      },
    ),
    testUnit(
      'knight',
      'heavyCavalry',
      ['cavalry', 'heavy_cavalry', 'shock', 'armored'],
      [10, 7, 5, 3],
      [60, 15, 1.5, 240],
    ),
    testUnit('archer', 'auxiliary', ['infantry', 'auxiliary'], [2, 2, 4, 1.5], [25, 5, 0.6, 90], {
      auxiliary: { attack: percent(5), mobility: 0, food: 0 },
    }),
    testUnit('engineer', 'auxiliary', ['infantry', 'auxiliary'], [2, 2, 4, 1.5], [25, 5, 0.6, 90], {
      auxiliary: { attack: 0, mobility: percent(5), food: percent(10) },
    }),
    testUnit(
      'sellsword',
      'lightInfantry',
      ['infantry', 'light_infantry'],
      [6, 4, 5, 2],
      [20, 0, 0.5, 90],
      { mercenary: { days: 360, maxDays: 1080 }, landsFreely: true },
    ),
    testUnit('siege', 'auxiliary', ['artillery', 'auxiliary'], [2, 2, 4, 1.5], [30, 6, 0.72, 90], {
      elite: true,
      needsRouteWithRoster: 'test',
    }),
    testUnit('rebels', 'base', ['infantry', 'base'], [2, 2, 4, 1], [10, 0, 0.2, 30]),
    testUnit(
      'mage',
      'heavyInfantry',
      ['infantry', 'heavy_infantry', 'battlemage'],
      [8, 8, 3, 3],
      [40, 10, 1, 180],
    ),
  ],
  rosters: {
    test: ['levy', 'spear', 'knight', 'archer', 'engineer', 'sellsword', 'mage'],
    other: ['levy', 'siege'],
    rebels: ['rebels'],
  },
  countryRoster: { north: 'test', south: 'test', east: 'other' },
  regimentSize: fixed(1000),
  movement: {
    daysBase: 50,
    terrainCost: {
      plains: fixed(1),
      desert: fixed(1.25),
      hills: fixed(1.5),
      forest: fixed(1.5),
      marsh: fixed(1.5),
      jungle: fixed(2),
      mountains: fixed(2),
    },
    infrastructurePerLevel: percent(5),
  },
  supply: {
    base: 5,
    perInfrastructure: 1,
    ownLand: fixed(2),
    desert: fixed(0.5),
    coldWinter: fixed(0.5),
    winterMonths: [12, 1, 2],
  },
  attrition: { perTenPercentOver: percent(1), desert: percent(1), perTenPercentShort: percent(1) },
  food: { perSoldiers: 5000, perDay: fixed(0.15) },
  shortage: { perTenPercent: percent(5) },
  equipmentShortage: { strengthAtNone: percent(50) },
  refillPerMonth: percent(10),
  moraleRecovery: { friendly: percent(10), elsewhere: percent(5) },
  moraleScale: fixed(10),
  auxiliaryCaps: { attack: percent(25), mobility: percent(25), food: percent(50) },
  commanders: {
    candidates: 3,
    statChances: [25, 25, 20, 15, 10, 5],
    ageMin: 20,
    ageMax: 35,
    salaryPerPoint: fixed(0.5),
    death: { base: percent(2), fromAge: 50, perYear: percent(1) },
    retire: { fromAge: 55, chance: percent(10) },
  },
  mercenaries: { costMultiplier: fixed(1.5), upkeepMultiplier: fixed(1.5), noticeDays: 30 },
  minorRoster: 'test',
  battle: {
    dice: [fixed(0.75), fixed(0.85), ONE, ONE, fixed(1.15), fixed(1.25)],
    loss: percent(1.5),
    ratioLimit: fixed(3),
    eliteLossCut: percent(20),
    commanderPerPoint: percent(10),
    moralePenalty: fixed(0.5),
    matchup: { strong: percent(25), weak: percent(25) },
    moraleDrain: ONE,
    moraleDamage: {
      artillery: { points: fixed(0.5), days: null },
      battlemage: { points: fixed(0.3), days: null },
      shock: { points: ONE, days: 3 },
    },
    extraDamage: { elite: fixed(0.5), base: fixed(2) },
    annihilate: { withinDays: 2, below: percent(10) },
    attackMorale: percent(25),
  },
  rebels: {
    roster: 'rebels',
    peoplePerRegiment: 10000,
    beaten: { localStability: fixed(5), months: 12 },
  },
  war: {
    claims: {
      below: 30,
      gold: fixed(20),
      goldPerPoint: fixed(2),
      powerPerDay: fixed(0.25),
      months: 3,
      pointsPerMonth: 5,
      years: 5,
    },
    declare: { below: 30, power: fixed(20), noClaimStability: fixed(-20) },
    joining: {
      relationshipOffset: -50,
      defensivePact: 20,
      otherSide: -50,
      refusedRelationship: fixed(-30),
    },
    siege: {
      occupyDays: 10,
      fortressDays: 60,
      minDays: 10,
      cut: { engineer: percent(10), siege: percent(25) },
    },
    weights: {
      perPeople: 100_000,
      infrastructure: percent(25),
      perBuilding: fixed(0.5),
      capitalTimes: 2,
      min: fixed(0.5),
    },
    support: {
      start: fixed(100),
      fatigue: { stability: fixed(0.2), tax: percent(0.2), fade: fixed(5) },
      timeLoss: fixed(0.5),
      casualtyLossPerPercent: fixed(1),
      occupationLossPerPercent: fixed(0.1),
      occupationDoubleAbove: fixed(50),
      winningAt: fixed(25),
      winningLoss: percent(50),
      battle: fixed(1),
      termsAt: fixed(50),
    },
    battlePoints: { won: fixed(1), annihilated: fixed(3) },
    peace: {
      opensAt: fixed(50),
      stalemateYears: 5,
      stalemateBand: fixed(10),
      capitulateAt: fixed(100),
      termYears: 4,
      askAgainMonths: 6,
      provinceCostTimes: 2,
    },
    terms: {
      reparations: { cost: fixed(15), tax: percent(10) },
      guaranteedTrade: { cost: fixed(10) },
      humiliation: { cost: fixed(15), stability: fixed(-20) },
      ransomPerPoint: fixed(10),
    },
    acceptance: { armiesStand: fixed(-10), armiesStandShare: percent(50), capitalHeld: fixed(10) },
    capture: percent(50),
    cores: {
      integration: {
        afterYears: 5,
        peoplePerGold: 2000,
        minGold: 25,
        baseMonths: 12,
        peoplePerMonth: 25000,
      },
      tax: percent(-50),
      manpower: percent(-50),
      localStability: fixed(-10),
      wholeRegions: ['east'],
    },
    breakawayMonths: 6,
    truceYears: 5,
  },
}

/** The base game's trade values. */
export const TEST_TRADE_RULES: TradeRules = {
  values: {
    food: fixed(0.05),
    goods: fixed(1),
    minerals: fixed(0.1),
    equipment: fixed(0.2),
    luxuries: fixed(0.1),
    coal: fixed(0.2),
  },
  merchantGoldPerMonth: fixed(15),
  tariff: percent(10),
  open: { monthsOfTax: 1, minGold: fixed(10), domesticShare: percent(50), editShare: percent(50) },
  relationship: {
    start: fixed(20),
    growth: fixed(1),
    growthPerMore: fixed(0.5),
    decline: fixed(1),
    customsUnion: percent(50),
  },
  acceptBelow: 30,
  food: { spareAboveDays: 60, wantedUpToDays: 90, reserveMonthsOfTax: 1 },
  stocks: {
    minerals: { wantDays: 90, spareDays: 180 },
    coal: { wantDays: 90, spareDays: 180 },
    goods: { wantDays: 90, wantPlus: fixed(200), spareDays: 180, sparePlus: fixed(1000) },
    equipment: { wantMonths: 12, wantPlus: fixed(500), spareMonths: 36, sparePlus: fixed(500) },
  },
  prices: {
    empty: fixed(2),
    wanted: fixed(1),
    spare: fixed(0.75),
    glut: fixed(0.5),
    food: { wantDays: 90, spareDays: 180 },
    luxuriesGlut: fixed(2),
  },
  reserveMonthsOfTax: 1,
  luxuries: {
    rareWeight: fixed(1.5),
    rarePrice: percent(50),
    variety: { stability: fixed(1), tax: percent(1) },
  },
  large: { provinces: 25, change: percent(25), friendlyFrom: 60 },
  domestic: { tax: percent(5), merchantGoldPerMonth: fixed(15) },
}

/** The base game's diplomacy values. */
export const TEST_DIPLOMACY_RULES: DiplomacyRules = {
  power: { cap: fixed(100), start: fixed(50), perDay: fixed(0.5), perEmbassy: percent(5) },
  driftPerMonth: fixed(1),
  action: { powerPerDay: fixed(0.5), pointsPerDay: fixed(0.25) },
  embassyDiscount: percent(25),
  treaties: {
    embassy: { cost: fixed(30), threshold: 50, needsEmbassy: false, years: null },
    nonAggression: { cost: fixed(20), threshold: 50, needsEmbassy: true, years: 4 },
    defensivePact: { cost: fixed(30), threshold: 60, needsEmbassy: true, years: null },
    customsUnion: { cost: fixed(30), threshold: 60, needsEmbassy: true, years: null },
    alliance: { cost: fixed(50), threshold: 80, needsEmbassy: true, years: null },
    royalMarriage: { cost: fixed(20), threshold: 60, needsEmbassy: true, years: null },
  },
  customsUnionBreaksBelow: 50,
  royalMarriageBaseline: fixed(15),
  embargo: { cost: fixed(10), below: 30 },
  insult: { cost: fixed(20), points: fixed(20), blockMonths: 6, againMonths: 12 },
  breaking: { partner: fixed(-30), others: fixed(-5), byCountry: {} },
  acceptance: {
    attitude: { friendly: 10, neutral: 0, hostile: -20 },
    proposerEmbassy: 5,
    targetEmbassy: 5,
    federation: 20,
    empireAlliance: -50,
    perAlliance: -10,
    embargoed: -100,
  },
}

/**
 * North is a kingdom of culture `test`; south has no ruler. Five traits (pious 1 in 2, dissolute 1 in 4,
 * engineer 1 in 8, tyrant and reserved 1 in 16) and the base game's chances of death and birth. North's
 * queen starts `reserved`, whose only effect comes later, so national stability starts at 50.
 */
export const TEST_DYNASTY_RULES: DynastyRules = {
  realms: {
    north: { government: 'kingdom', culture: 'test' },
    south: { government: 'none', culture: null },
  },
  cultures: {
    test: {
      male: ['bert', 'carl', 'emil', 'finn', 'gus'],
      female: ['anna', 'dora', 'eva', 'fay', 'gia'],
    },
  },
  traits: [
    {
      id: 'pious',
      chance: percent(50),
      stability: fixed(10),
      corruption: 0,
      production: 0,
      diplomacy: 0,
      trade: 0,
      attack: 0,
      defense: 0,
      research: percent(-15),
    },
    {
      id: 'dissolute',
      chance: percent(25),
      stability: 0,
      corruption: percent(5),
      production: 0,
      diplomacy: 0,
      trade: 0,
      attack: 0,
      defense: 0,
      research: 0,
    },
    {
      id: 'engineer',
      chance: percent(12.5),
      stability: 0,
      corruption: 0,
      production: percent(10),
      diplomacy: 0,
      trade: 0,
      attack: 0,
      defense: 0,
      research: percent(15),
    },
    {
      id: 'tyrant',
      chance: percent(6.25),
      stability: fixed(-10),
      corruption: percent(10),
      production: 0,
      diplomacy: percent(-20),
      trade: 0,
      attack: 0,
      defense: 0,
      research: 0,
    },
    {
      id: 'reserved',
      chance: percent(6.25),
      stability: 0,
      corruption: 0,
      production: 0,
      diplomacy: percent(-20),
      trade: 0,
      attack: 0,
      defense: 0,
      research: 0,
    },
  ],
  death: [
    { from: 0, chance: percent(0.5) },
    { from: 40, chance: percent(2) },
    { from: 60, chance: percent(6) },
    { from: 70, chance: percent(15) },
  ],
  childDeath: percent(2),
  birth: { chance: percent(15), motherFrom: 18, motherTo: 45 },
  revealAge: 13,
  adultAge: 16,
  regencyStability: fixed(-5),
  crisis: { stabilityTarget: fixed(-20), months: 24, age: [25, 50] },
  electionAge: [45, 60],
  heirCost: { passOver: fixed(-10), daughter: fixed(-15) },
  announced: ['north'],
  chronicleLength: 20,
  marriage: { event: 'marriage_offer', delayMonths: 6, retryMonths: 12, age: [16, 30], matches: 2 },
  natureShows: { event: 'nature_shows', traits: ['reserved', 'dissolute', 'tyrant'] },
  plots: [
    {
      id: 'monastery',
      target: 'child',
      cooldownYears: 0,
      effects: [
        { kind: 'gold', months: fixed(-3) },
        { kind: 'stability', points: fixed(-5) },
        { kind: 'leaveFamily' },
      ],
    },
    {
      id: 'accident',
      target: 'child',
      cooldownYears: 5,
      effects: [
        { kind: 'gold', months: fixed(-1) },
        {
          kind: 'gamble',
          outcomes: [
            { id: 'dies', chance: percent(67), effects: [{ kind: 'dies' }] },
            {
              id: 'exposed',
              chance: percent(33),
              effects: [
                { kind: 'stability', points: fixed(-20) },
                { kind: 'gold', months: fixed(-3) },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'abdication',
      target: 'ruler',
      cooldownYears: 0,
      effects: [
        { kind: 'gold', months: fixed(-6) },
        { kind: 'stability', points: fixed(-10) },
        { kind: 'leaveFamily' },
      ],
    },
    {
      id: 'illness',
      target: 'ruler',
      cooldownYears: 5,
      effects: [
        { kind: 'gold', months: fixed(-2) },
        {
          kind: 'gamble',
          outcomes: [
            { id: 'dies', chance: percent(67), effects: [{ kind: 'dies' }] },
            {
              id: 'exposed',
              chance: percent(33),
              effects: [
                { kind: 'stability', points: fixed(-25) },
                { kind: 'gold', months: fixed(-6) },
              ],
            },
          ],
        },
      ],
    },
  ],
}

export type Mutable<T> = { -readonly [K in keyof T]: T[K] extends object ? Mutable<T[K]> : T[K] }

/** The test rules with one-off changes. */
export function withRules(edit: (rules: Mutable<GameRules>) => void): GameRules {
  const rules = JSON.parse(JSON.stringify(testRules())) as Mutable<GameRules>
  edit(rules)
  return rules as GameRules
}

/** Adds east, which holds no land, to `r`: see `withEast`. */
function addEast(r: Mutable<GameRules>): void {
  r.countries.push('east')
  r.dynasty.realms.east = { government: 'empire', culture: 'test' }
  r.start.dynasties.east = {
    house: null,
    ruler: { given: 'gus', sex: 'male', age: 45, regnal: 1, trait: 'pious' },
    spouse: { given: 'fay', age: 40 },
    children: [],
  }
  r.start.relations.value[pairKey('north', 'east')] = fixed(20)
  r.start.relations.attitude[pairKey('north', 'east')] = 'hostile'
  r.start.relations.value[pairKey('south', 'east')] = fixed(70)
  r.start.relations.attitude[pairKey('south', 'east')] = 'friendly'
}

/** Gives east in `r` its harbour, f: see `withHarbour`. */
function addHarbour(r: Mutable<GameRules>): void {
  r.provinces.push({
    key: 'f',
    terrain: 'plains',
    features: ['shore'],
    region: 'east',
    neighbors: [],
    waters: ['north_sea'],
    seaZones: ['north_sea'],
    luxury: null,
  })
  r.seas.find((s) => s.key === 'north_sea')!.touches.push('f')
  r.start.owners.f = 'east'
  r.start.capitals.east = 'f'
  r.start.population.f = 10_000
  r.start.buildings.e = ['trading_port']
  r.start.buildings.f = ['trading_port']
  r.start.relations.value[pairKey('north', 'east')] = fixed(50)
  r.start.relations.attitude[pairKey('north', 'east')] = 'neutral'
}

/**
 * The test rules plus `east`: an empire of culture `test` with no provinces, ruled by Emperor Gus (45,
 * pious) and his wife Fay, childless.
 * North–south 50 (neutral), north–east 20 (hostile), south–east 70 (friendly); no federation.
 */
export function withEast(edit: (rules: Mutable<GameRules>) => void = () => {}): GameRules {
  return withRules((r) => {
    addEast(r)
    edit(r)
  })
}

/**
 * `withEast`, but east holds f: a plains shore capital on the north sea with no land neighbours and 10 000
 * people, so north reaches it only by sea. North–east is 50 (neutral), and e and f start with a trading port.
 */
export function withHarbour(edit: (rules: Mutable<GameRules>) => void = () => {}): GameRules {
  return withEast((r) => {
    addHarbour(r)
    edit(r)
  })
}

/** The base game's 30 gold a merchant, a guild with no bonus to growth or tariffs, and no AI with a rival. */
const plainTrade = (r: Mutable<GameRules>) => {
  r.ai = { ...r.ai, profiles: r.ai.profiles.map((p) => ({ ...p, rivals: [] })) }
  r.trade.merchantGoldPerMonth = fixed(30)
  r.buildings = r.buildings.map((b) =>
    b.id === 'merchant_guild'
      ? { ...b, effects: { ...b.effects, tariffBonus: 0, growthBonus: 0 } }
      : b,
  )
}

/**
 * Rules for a middleman: `withEast` where east holds d, its capital, so south's c touches both north's a and d;
 * 30 gold a merchant, and a merchant guild that only gives merchants.
 */
export function middlemanRules(edit: (rules: Mutable<GameRules>) => void = () => {}): GameRules {
  return withEast((r) => {
    r.start.owners.d = 'east'
    r.start.capitals.east = 'd'
    plainTrade(r)
    edit(r)
  })
}

/** `withHarbour` with the same trade: east's f is reached only by sea. */
export function seaMiddlemanRules(edit: (rules: Mutable<GameRules>) => void = () => {}): GameRules {
  return withHarbour((r) => {
    plainTrade(r)
    edit(r)
  })
}

/** The same with south reached by sea too, over the deep: north's e touches only the north sea, where f also lies. */
export function twoSeaMiddlemanRules(
  edit: (rules: Mutable<GameRules>) => void = () => {},
): GameRules {
  return withSeaLane((r) => {
    addEast(r)
    addHarbour(r)
    r.start.buildings.e = [...r.start.buildings.e!, 'shipyard', 'military_port']
    plainTrade(r)
    edit(r)
  })
}

/** `state` with only `owner`'s middleman route, of one pair, from `seller` to `buyer`. */
export function withMiddleman(
  state: GameState,
  [owner, seller, buyer]: readonly [owner: string, seller: string, buyer: string],
  change: Partial<MiddlemanRoute> = {},
): GameState {
  const route: MiddlemanRoute = {
    id: 'route-1',
    owner,
    merchants: 2,
    relationship: fixed(100),
    stopped: false,
    since: state.day,
    month: EMPTY_MONTH,
    lastMonth: null,
    limit: null,
    kind: 'middleman',
    seller,
    buyer,
    good: 'minerals',
    ...change,
  }
  return { ...state, trade: { ...state.trade, routes: [route], next: 2 } }
}

/**
 * Three rich countries with no armies, at 50 with each other, north and south with two guilds in their capitals. North
 * has endless minerals at half their value and uses none; east has none, uses 100 a day and pays twice their value.
 */
export function middlemanWorld(rules: GameRules, player = 'south'): GameState {
  let s = newGame(rules, 1, player)
  s = { ...s, military: { ...s.military, armies: {} } }
  for (const key of ['a', 'c']) {
    const built = [...s.provinces[key]!.buildings, 'merchant_guild', 'merchant_guild']
    s = withWorkingBuildings(s, rules, key, built)
  }
  for (const id of ['north', 'south', 'east']) {
    s = withMarket(setStock(s, id, 'gold', fixed(100_000)), rules, id)
  }
  for (const [a, b] of [
    ['north', 'south'],
    ['north', 'east'],
    ['south', 'east'],
  ] as const) {
    s = withRelation(s, a, b, 50)
  }
  s = withMarket(setStock(s, 'north', 'minerals', 1e12), rules, 'north', {}, { minerals: 0.5 })
  s = setStock(s, 'east', 'minerals', 0)
  return withMarket(s, rules, 'east', { minerals: [0, 100] }, { minerals: 2 })
}

/**
 * `withHarbour`, but north reaches south only through east: a no longer touches d, and f, east's port on north's
 * water, does (f–d–c, d unowned). South has no port.
 */
export function withLanding(edit: (rules: Mutable<GameRules>) => void = () => {}): GameRules {
  return withHarbour((r) => {
    const at = (key: string) => r.provinces.find((p) => p.key === key)!
    at('a').neighbors = ['b']
    at('d').neighbors = ['c', 'f']
    at('f').neighbors = ['d']
    edit(r)
  })
}

/**
 * The test rules where c, south's capital, is a shore on the north sea's south_sea zone with a trading port,
 * a shipyard and a military port.
 */
export function withSouthPort(edit: (rules: Mutable<GameRules>) => void = () => {}): GameRules {
  return withRules((r) => {
    const c = r.provinces.find((p) => p.key === 'c')!
    c.features = [...c.features, 'shore']
    c.waters = ['north_sea']
    r.start.buildings.c = [
      ...(r.start.buildings.c ?? []),
      'trading_port',
      'shipyard',
      'military_port',
    ]
    edit(r)
  })
}

/**
 * `withSouthPort`, and e with a trading port, a shipyard and a military port, so north's route to south goes
 * by sea over north_sea, north_deep and south_sea.
 */
export function withSeaLane(edit: (rules: Mutable<GameRules>) => void = () => {}): GameRules {
  return withSouthPort((r) => {
    r.start.buildings.e = [
      ...(r.start.buildings.e ?? []),
      'trading_port',
      'shipyard',
      'military_port',
    ]
    edit(r)
  })
}

export function editCountry(state: GameState, id: string, edit: Partial<CountryState>): GameState {
  return { ...state, countries: { ...state.countries, [id]: { ...state.countries[id]!, ...edit } } }
}

function editProvince(state: GameState, key: string, edit: Partial<ProvinceState>): GameState {
  return {
    ...state,
    provinces: { ...state.provinces, [key]: { ...state.provinces[key]!, ...edit } },
  }
}

/** Every country's harvest set to `harvest`. */
export function withHarvest(state: GameState, country: string, harvest: string): GameState {
  return editCountry(state, country, { harvest })
}

/** Every country's harvest set to normal, so tests don't depend on the roll. */
export function normal(state: GameState): GameState {
  return Object.keys(state.countries).reduce((s, id) => withHarvest(s, id, 'normal'), state)
}

/** `key` with these buildings, each with no staff (the test world's buildings need none unless given jobs). */
export function withBuildings(state: GameState, key: string, buildings: string[]): GameState {
  return editProvince(state, key, { buildings, staff: buildings.map(() => EMPTY_STAFF) })
}

/** The test world with `jobs` given to the buildings named (the rest keep none). */
export function withJobs(
  jobs: Readonly<Record<string, Partial<Record<JobClass, number>>>>,
): GameRules {
  return withRules((r) => {
    r.buildings = r.buildings.map((b) =>
      jobs[b.id] ? { ...b, jobs: { lowWage: 0, middle: 0, elites: 0, ...jobs[b.id] } } : b,
    )
  })
}

/** `key` with these buildings, each with the staff given (none where the list is short). */
export function withStaffed(
  state: GameState,
  key: string,
  buildings: string[],
  staff: readonly Partial<Staff>[],
): GameState {
  return editProvince(state, key, {
    buildings,
    staff: buildings.map((_, i) => ({ ...EMPTY_STAFF, ...staff[i] })),
  })
}

/** `key` with these buildings, every job filled as far as its people go (low-wage by its slaves first). */
export function withWorkingBuildings(
  state: GameState,
  rules: GameRules,
  key: string,
  buildings: string[],
): GameState {
  return editProvince(state, key, fullyStaffed(rules, { ...state.provinces[key]!, buildings }))
}

/** `key` with a shipyard added to its buildings. */
export function withShipyard(state: GameState, key: string): GameState {
  return withBuildings(state, key, [...state.provinces[key]!.buildings, 'shipyard'])
}

/** `key` with a military port added to its buildings. */
export function withMilitaryPort(state: GameState, key: string): GameState {
  return withBuildings(state, key, [...state.provinces[key]!.buildings, 'military_port'])
}

export function setConstruction(
  state: GameState,
  key: string,
  construction: Construction | null,
): GameState {
  return editProvince(state, key, { construction })
}

export function setStock(
  state: GameState,
  country: string,
  stock: StockId,
  value: Fixed,
): GameState {
  const current = state.countries[country]!
  return editCountry(state, country, { stock: { ...current.stock, [stock]: value } })
}

/** `country` making and using `flows` a day, with its prices at `factors` of the goods' values (1 when not given). */
export function withMarket(
  state: GameState,
  rules: GameRules,
  country: string,
  flows: Partial<Record<StockGood, [made: number, used: number]>> = {},
  factors: Partial<Record<TradeGood, number>> = {},
): GameState {
  const goods = ['food', 'goods', 'minerals', 'equipment', 'coal'] as const
  const day = Object.fromEntries(
    goods.map((g) => {
      const [made, used] = flows[g] ?? [0, 0]
      return [g, { made: fixed(made), used: fixed(used) }]
    }),
  ) as DayFlows
  const prices = { ...rules.trade.values }
  for (const [g, f] of Object.entries(factors) as [TradeGood, number][])
    prices[g] = mul(prices[g], fixed(f))
  return editCountry(state, country, { flows: day, prices })
}

/** `country`'s luxuries today: what it made (units of its own kinds among them) and wanted, nothing traded yet. */
export function withLuxuriesToday(
  state: GameState,
  country: string,
  day: { made?: number; wanted?: number; kinds?: Readonly<Record<string, number>> },
): GameState {
  const kinds = Object.fromEntries(
    Object.entries(day.kinds ?? {}).map(([kind, units]) => [kind, fixed(units)]),
  )
  return editCountry(state, country, {
    luxuriesToday: {
      made: fixed(day.made ?? 0),
      wanted: fixed(day.wanted ?? 0),
      sold: 0,
      bought: 0,
      worth: 0,
      kinds,
    },
  })
}

/** `days` days later, with the given rules. */
export function runDays(state: GameState, days: number, rules: GameRules = testRules()): GameState {
  let s = state
  for (let i = 0; i < days; i++) s = advanceDay(s, rules)
  return s
}

/** A country's national stability set to `stability` (points as Fixed). */
export function setStability(state: GameState, country: string, stability: Fixed): GameState {
  return editCountry(state, country, { stability })
}

/** A country's tax level set directly, as the command would. */
export function setTaxLevel(state: GameState, country: string, taxLevel: string): GameState {
  return editCountry(state, country, { taxLevel })
}

/** One province's state with `edit` applied. */
export function withProvince(
  state: GameState,
  key: string,
  edit: Partial<ProvinceState>,
): GameState {
  return editProvince(state, key, edit)
}

/** A province set in or out of revolt. */
/** `country` with an advisor of `type` and `stat` hired, named from the first names in the lists. */
export function withAdvisor(
  state: GameState,
  country: string,
  type: string,
  stat: number,
): GameState {
  const { names } = testRules().advisors
  const advisor = {
    id: `${type}-test`,
    type,
    given: names.given[0]!,
    family: names.family[0]!,
    stat,
  }
  return editCountry(state, country, {
    advisors: { ...state.countries[country]!.advisors, [type]: advisor },
  })
}

export function setRevolt(state: GameState, key: string, revolt = true): GameState {
  return editProvince(state, key, { revolt })
}

/** `country` with `modifier` added, as an event or decision would. */
export function withModifier(state: GameState, country: string, modifier: Modifier): GameState {
  const here = state.countries[country]!
  return { ...state, countries: { ...state.countries, [country]: addModifier(here, modifier) } }
}

/** A modifier lasting long past any test, from a source named for its kind. */
export function lasting(
  kind: Modifier['kind'],
  amount: Fixed,
  province: string | null = null,
): Modifier {
  return { from: 'event', source: `test_${kind}`, kind, amount, province, until: 10_000_000 }
}

/** The state with `country`'s dynasty changed by `edit`. */
export function editDynasty(
  state: GameState,
  country: string,
  edit: (dynasty: Dynasty) => Dynasty,
): GameState {
  const here = state.countries[country]!
  return {
    ...state,
    countries: { ...state.countries, [country]: { ...here, dynasty: edit(here.dynasty!) } },
  }
}

/** The state with `country`'s ruler given `trait`. */
export function withRulerTrait(state: GameState, country: string, trait: string): GameState {
  return editDynasty(state, country, (d) => ({ ...d, ruler: { ...d.ruler, trait } }))
}

/** A test profile: like Kush, every number as in the base game. */
export const testProfile = (id: string, edit: Partial<AiProfile> = {}): AiProfile => ({
  id,
  friends: [],
  rivals: [],
  attacks: 'never',
  ratio: fixed(1.3),
  withoutClaim: false,
  priorities: { army: percent(40), navy: percent(10), building: percent(30), trade: percent(20) },
  armyShare: percent(40),
  warArmyShare: percent(60),
  actionsPerMonth: 3,
  prefers: 'provinces',
  tradeMinded: false,
  research: ['production'],
  advisors: ['treasury'],
  embargoRivals: false,
  navyShare: percent(10),
  guardsColonialLanes: false,
  habits: {},
  weights: TEST_WEIGHTS,
  meter: null,
  stages: [],
  ...edit,
})

/** The base game's default weights. */
export const TEST_WEIGHTS: AiWeights = {
  gold: fixed(3),
  stability: fixed(1),
  meter: fixed(1),
  relations: fixed(0.2),
  land: fixed(10),
  safety: fixed(15),
}

/** Kush's content temperament: it attacks only its rivals and wants a pact with every neighbour. */
export const CONTENT: Temperament = {
  id: 'content',
  chance: percent(100),
  attacks: 'rivals',
  pactsWithNeighbours: true,
  decisions: [],
}

/** `state` with `country`'s temperament set to `id`. */
export function withTemperament(state: GameState, country: string, id: string): GameState {
  return {
    ...state,
    factions: { ...state.factions, [country]: { ...state.factions[country]!, temperament: id } },
  }
}

/** The AI's test rules: south uses `southern` (rival north, attacks rivals and neighbours). */
export const TEST_AI_RULES: AiRules = {
  profiles: [
    testProfile('defensive'),
    testProfile('rebel_state'),
    testProfile('southern', {
      rivals: ['north'],
      attacks: 'rivalsAndNeighbours',
      embargoRivals: true,
    }),
  ],
  countries: { south: 'southern' },
  armyEveryDays: 5,
  retreatWithin: 2,
  gather: { percent: 25, within: 3 },
  attackRatio: fixed(1.2),
  reserveMonths: 6,
  minStability: fixed(30),
  warManpower: percent(50),
  reachShare: fixed(0.75),
  busyRatio: fixed(0.75),
  // Off in the tests unless one turns it on: their gold is often far above their bills.
  idleGold: null,
  swapShare: percent(10),
  savings: {
    limits: { army: fixed(300), navy: fixed(300), building: fixed(400), trade: fixed(250) },
    war: percent(50),
    threatRatio: fixed(0.5),
    threat: percent(33),
    luxuriesBelow: percent(75),
    unhappy: percent(33),
  },
  peace: { demandAt: fixed(50), whiteAt: fixed(-50), whiteStability: fixed(20) },
  economy: {
    tax: {
      high: 'high',
      moderate: 'moderate',
      low: 'low',
      highFrom: fixed(60),
      lowBelow: fixed(30),
    },
    foodShortDays: 30,
    foodShortWeight: fixed(3),
    fortressGoldPerMonth: fixed(2),
    proposeToPlayerMonths: 12,
    growthYears: 20,
    equipmentShortWeight: fixed(3),
    mineralsYears: 2,
    equipmentDrawdownMonths: 24,
    importBudget: percent(30),
    importBelow: percent(33),
    routePaybackMonths: 60,
    swap: percent(150),
    goodsSurplusYears: 3,
    goodsFloor: fixed(1000),
    shipMonths: 24,
    shipsAtOnce: 2,
    luxuryBudget: percent(25),
    middleman: percent(125),
    middlemanChoices: 3,
  },
  navy: { ready: percent(50), splitFrom: 6 },
  choices: {
    localStabilityShare: fixed(0.25),
    bonusPerPercent: fixed(0.5),
    treatyAsRelation: fixed(10),
    taskChance: percent(50),
  },
}

/** A waiting event or result, for tests that read its event and targets; throws on a notice or an ask. */
export function eventOf(
  p: PendingEvent | undefined,
): Extract<PendingEvent, { kind: 'event' | 'result' }> {
  if (!p || p.kind === 'notice' || p.kind === 'ask')
    throw new Error('expected an event or a result')
  return p
}

/** `country`'s diplomatic power set to `power` points. */
export function withPower(state: GameState, country: string, power: number): GameState {
  return editCountry(state, country, { diplomaticPower: fixed(power) })
}

/** The relationship between `a` and `b` set to `points` whole points. */
export function withRelation(state: GameState, a: string, b: string, points: number): GameState {
  return {
    ...state,
    diplomacy: {
      ...state.diplomacy,
      relations: { ...state.diplomacy.relations, [pairKey(a, b)]: fixed(points) },
    },
  }
}

/** `country` holding a standing claim on `on` until `until`. */
export function withClaim(state: GameState, country: string, on: string, until: number): GameState {
  return { ...state, war: { ...state.war, claims: [...state.war.claims, { country, on, until }] } }
}

/** A war running between `attackers` (the first leads) and `defenders` (the first leads), with no checks. */
export function withWar(
  state: GameState,
  attackers: readonly string[],
  defenders: readonly string[],
  claimed = false,
): GameState {
  const war = {
    id: `war-${state.war.nextId}`,
    attacker: attackers[0]!,
    defender: defenders[0]!,
    sides: { attackers, defenders },
    since: state.day,
    claimed,
    battles: 0,
    calm: { points: 0, since: state.day },
    captives: [],
    offerAfter: {},
  }
  return {
    ...state,
    war: { ...state.war, wars: [...state.war.wars, war], nextId: state.war.nextId + 1 },
  }
}

/** `treaty` added to the treaties as it is, with no checks. */
export function withTreaty(state: GameState, treaty: Treaty): GameState {
  return {
    ...state,
    diplomacy: { ...state.diplomacy, treaties: [...state.diplomacy.treaties, treaty] },
  }
}

/** A treaty of `kind` from `from` to `to` since `since`, never ending and with no rulers. */
export function treaty(kind: Treaty['kind'], from: string, to: string, since: number): Treaty {
  return { kind, from, to, since, until: null, rulers: null }
}

/** The same state on the next 1st of a month. */
export function onNextFirst(state: GameState, rules: GameRules = testRules()): GameState {
  let day = state.day + 1
  while (fromDayNumber(rules.calendar, day).day !== 1) day++
  return { ...state, day }
}

/**
 * `state` with an army added: one full regiment per unit (IDs `<army id>-r<n>`), at full morale unless
 * `extra` gives its morale. Later IDs the game hands out start past every number in its ID.
 */
export function addArmy(
  state: GameState,
  rules: GameRules,
  id: string,
  country: string,
  province: string,
  units: readonly string[],
  extra: Partial<Army> = {},
): GameState {
  const base: Army = {
    id,
    country,
    number: Number(id.replace(/\D/g, '')) || 1,
    province,
    regiments: units.map((unit, i) => ({
      id: `${id}-r${i}`,
      unit,
      soldiers: rules.military.regimentSize,
      mercenary: null,
    })),
    commander: null,
    morale: 0,
    path: [],
    progress: 0,
    retreating: false,
    ...extra,
  }
  const army = { ...base, morale: extra.morale ?? maxMorale(rules, base) }
  const taken = Number(id.replace(/\D/g, '')) || 0
  return {
    ...state,
    military: {
      ...state.military,
      armies: { ...state.military.armies, [id]: army },
      nextId: Math.max(state.military.nextId, taken + 1000),
    },
  }
}

/** `state` with only these armies: every other army removed. */
export function onlyArmies(state: GameState, ids: readonly string[]): GameState {
  const armies = Object.fromEntries(
    Object.entries(state.military.armies).filter(([id]) => ids.includes(id)),
  )
  return { ...state, military: { ...state.military, armies } }
}

/** `state` with battle `battle-1` in the attackers' province between armies already in it, fought `day` days. */
export function addBattle(
  state: GameState,
  attackers: readonly string[],
  defenders: readonly string[],
  extra: Partial<Battle> = {},
): GameState {
  const soldiers = (ids: readonly string[]) =>
    ids.reduce((sum, id) => sum + armySoldiers(state.military.armies[id]!), 0)
  const brought = (ids: readonly string[]) => {
    const men: Record<string, number> = {}
    for (const id of ids) {
      const army = state.military.armies[id]!
      men[army.country] = (men[army.country] ?? 0) + armySoldiers(army)
    }
    return men
  }
  const side = (ids: readonly string[]) => ({
    armies: ids,
    start: soldiers(ids),
    lost: 0,
    brought: brought(ids),
  })
  const battle: Battle = {
    id: 'battle-1',
    province: state.military.armies[attackers[0]!]!.province,
    day: 0,
    attacker: side(attackers),
    defender: side(defenders),
    joining: [],
    last: null,
    ...extra,
  }
  return {
    ...state,
    military: { ...state.military, battles: { ...state.military.battles, [battle.id]: battle } },
  }
}

/** A commander hired by `country` with these points. */
export function addCommander(
  state: GameState,
  country: string,
  id: string,
  offense: number,
  defense: number,
): GameState {
  const hired = state.military.commanders[country] ?? []
  const commander = {
    id,
    given: 'aldric',
    family: 'venn',
    offense,
    defense,
    born: state.day - 30 * 360,
  }
  return {
    ...state,
    military: {
      ...state.military,
      commanders: { ...state.military.commanders, [country]: [...hired, commander] },
    },
  }
}

/**
 * `state` with fleet `id` of `country` at `place` (docked when it is a port), one full-hull ship per type
 * (IDs `<id>-s<n>`) calling `home` home, at full morale unless `extra` gives its morale.
 */
export function addFleet(
  state: GameState,
  rules: GameRules,
  id: string,
  country: string,
  place: string,
  ships: readonly ShipType[],
  home = 'e',
  extra: Partial<Fleet> = {},
): GameState {
  const base: Fleet = {
    id,
    country,
    number: Number(id.replace(/\D/g, '')) || 1,
    place,
    docked: !rules.seas.some((z) => z.key === place),
    ships: ships.map((type, i) => ({
      id: `${id}-s${i}`,
      type,
      hull: shipOf(rules, type).hull,
      home,
    })),
    admiral: null,
    morale: 0,
    path: [],
    progress: 0,
    retreating: false,
    daysAway: 0,
    station: null,
    ...extra,
  }
  const fleet = { ...base, morale: extra.morale ?? maxFleetMorale(rules, base) }
  const taken = Number(id.replace(/\D/g, '')) || 0
  return {
    ...state,
    navy: {
      ...state.navy,
      fleets: { ...state.navy.fleets, [id]: fleet },
      nextId: Math.max(state.navy.nextId, taken + 1000),
    },
  }
}

/** `country`'s finished research set to `bonuses` and `unlocks`, as if its projects had given them. */
export function withResearchBonuses(
  state: GameState,
  country: string,
  bonuses: Record<string, Fixed>,
  unlocks: string[] = [],
): GameState {
  const here = state.research[country]!
  return { ...state, research: { ...state.research, [country]: { ...here, bonuses, unlocks } } }
}

/** `country`'s finished research set to `finished`, its bonuses and unlocks to match. */
export function withFinishedResearch(
  state: GameState,
  rules: GameRules,
  country: string,
  finished: readonly string[],
): GameState {
  const here = state.research[country]!
  return {
    ...state,
    research: {
      ...state.research,
      [country]: { ...here, finished, ...bonusesOf(rules, finished) },
    },
  }
}

/**
 * `rules` with `country` of `faction`, whose meters are `meters`; `starts` overrides countries' starts, and
 * each of `dormant` is a dormant country (added, a kingdom of culture `test`, when it isn't one already).
 */
export function withFaction(
  rules: GameRules,
  country: string,
  faction: string,
  meters: readonly MeterRules[],
  starts: Readonly<Record<string, Readonly<Record<string, Fixed>>>> = {},
  dormant: readonly string[] = [],
): GameRules {
  const copy = JSON.parse(JSON.stringify(rules)) as Mutable<GameRules>
  for (const id of [country, ...dormant]) {
    if (copy.countries.includes(id)) continue
    copy.countries.push(id)
    copy.dynasty.realms[id] = { government: 'kingdom', culture: 'test' }
    copy.military.countryRoster[id] ??= 'test'
  }
  copy.factions.of[country] = faction
  copy.factions.meters[faction] = JSON.parse(JSON.stringify(meters))
  copy.factions.starts = { ...copy.factions.starts, ...JSON.parse(JSON.stringify(starts)) }
  copy.factions.dormant = [...copy.factions.dormant, ...dormant]
  return copy as GameRules
}

/** Muberk's Balance of Power as the spec gives it: 0-100, start 50, moved only by events' leans. */
export const BALANCE_METER: MeterRules = {
  id: 'balanceOfPower',
  min: 0,
  max: fixed(100),
  start: fixed(50),
  drift: 0,
  inputs: [],
  bands: [
    { from: 0, effects: [] },
    {
      from: fixed(15),
      effects: [
        { stat: 'stability.target', amount: fixed(15), to: fixed(5) },
        { stat: 'army.attack', amount: percent(-10), to: percent(5) },
        { stat: 'army.defense', amount: percent(-10), to: percent(5) },
      ],
    },
    {
      from: fixed(40),
      effects: [
        { stat: 'stability.target', amount: fixed(5) },
        { stat: 'army.attack', amount: percent(5) },
        { stat: 'army.defense', amount: percent(5) },
      ],
    },
    {
      from: fixed(60),
      effects: [
        { stat: 'stability.target', amount: fixed(5), to: fixed(-10) },
        { stat: 'army.attack', amount: percent(5), to: percent(15) },
        { stat: 'army.defense', amount: percent(5), to: percent(15) },
      ],
    },
    {
      from: fixed(85),
      effects: [
        { stat: 'stability.target', amount: fixed(-10) },
        { stat: 'army.attack', amount: percent(15) },
        { stat: 'army.defense', amount: percent(15) },
      ],
    },
  ],
  triggers: [],
}

/** Mercia's Merchant Council as the spec gives it: 1-100, start 55, drifting up with its routes. */
export const COUNCIL_METER: MeterRules = {
  id: 'councilPower',
  min: fixed(1),
  max: fixed(100),
  start: fixed(55),
  drift: fixed(0.2),
  inputs: [{ kind: 'perActiveTradeRoute', amount: fixed(0.05) }],
  bands: [
    { from: fixed(1), effects: [{ stat: 'trade.income', amount: percent(-20) }] },
    { from: fixed(30), effects: [] },
    {
      from: fixed(70),
      effects: [
        { stat: 'trade.income', amount: percent(20) },
        { stat: 'trade.income', amount: percent(-10), atWar: true },
      ],
    },
  ],
  triggers: [],
}

/** `country`'s `meter` set to `value`, with `lean` (none by default). */
export function withMeter(
  state: GameState,
  country: string,
  meter: string,
  value: Fixed,
  lean: { perMonth: Fixed; until: number } | null = null,
): GameState {
  const here = state.factions[country]!
  return {
    ...state,
    factions: {
      ...state.factions,
      [country]: { ...here, meters: { ...here.meters, [meter]: { value, lean } } },
    },
  }
}

/** The testers' one meter, `mood`: 0-100, start 50, still. */
export const MOOD_METER: MeterRules = {
  id: 'mood',
  min: 0,
  max: fixed(100),
  start: fixed(50),
  drift: 0,
  inputs: [],
  bands: [{ from: 0, effects: [] }],
  triggers: [],
}

/** The testers' great revolt: into the dormant rebelland after 6 months, a third of each army defecting. */
export const UPRISING: GreatRevoltRules = {
  id: 'uprising',
  to: 'rebelland',
  waitMonths: 6,
  garrisonWaitMonths: null,
  defectOneIn: 3,
  reset: { meter: 'mood', value: fixed(50) },
}

/** North of the testers, with one meter and one great revolt into the dormant rebelland. */
export function revoltRules(): GameRules {
  const rules = withFaction(testRules(), 'north', 'testers', [MOOD_METER], {}, ['rebelland'])
  return { ...rules, factions: { ...rules.factions, causes: [UPRISING] } }
}

/**
 * A regional meter, `grip`, 0-100: one value for each region north holds but `home`, starting at 60 (`r2` at
 * 55) and at 30 in a region gained later; it drifts −0.5 a month and −0.5 more where the region's slaves are
 * above 40%. Below 20 it adds revolt risk to its region's provinces, 10% at 0 sliding to none at 20.
 */
export const REGIONAL_METER: MeterRules = {
  id: 'grip',
  min: 0,
  max: fixed(100),
  start: fixed(60),
  drift: fixed(-0.5),
  inputs: [{ kind: 'slaveShare', above: percent(40), amount: fixed(-0.5) }],
  bands: [
    { from: 0, effects: [{ stat: 'revolt.risk', amount: percent(10), to: 0 }] },
    { from: fixed(20), effects: [] },
    { from: fixed(50), effects: [] },
  ],
  triggers: [],
  regional: { except: ['home'], starts: { r2: fixed(55) }, regained: fixed(30) },
}

/**
 * North as the masters with the regional meter, its provinces in three regions: a in `home` (not covered),
 * b in `r1` and e in `r2`; c and d keep `east`.
 */
export function regionalRules(): GameRules {
  const placed = withRules((r) => {
    const region = { a: 'home', b: 'r1', e: 'r2' } as Record<string, string>
    r.provinces = r.provinces.map((p) => (region[p.key] ? { ...p, region: region[p.key]! } : p))
  })
  return withFaction(placed, 'north', 'masters', [REGIONAL_METER])
}

/**
 * `regionalRules` with north's AI profile, `masters`, steering grip to 50-100 (no war below 40, suppressing
 * below 50) with south its rival, and thralls (raised from slaves, strong for their gold) costing grip 2 at the
 * order.
 */
export function mastersAiRules(): GameRules {
  const base = regionalRules()
  const thrall = {
    ...base.military.units[0]!,
    id: 'thrall',
    attack: fixed(10),
    defense: fixed(10),
    fromSlaves: true,
    onRecruit: { meter: 'grip', amount: fixed(-2) },
  }
  const masters = testProfile('masters', {
    rivals: ['south'],
    attacks: 'rivals',
    meter: { id: 'grip', min: fixed(50), max: fixed(100), warFrom: fixed(40) },
    habits: { suppression: { below: fixed(50) } },
  })
  return {
    ...base,
    military: {
      ...base.military,
      units: [...base.military.units, thrall],
      rosters: { ...base.military.rosters, test: [...base.military.rosters.test!, 'thrall'] },
    },
    ai: { ...TEST_AI_RULES, profiles: [...TEST_AI_RULES.profiles, masters] },
  }
}

/** `country`'s regional `meter` in `region` set to `value`, its value kept the lowest. */
export function withRegionValue(
  state: GameState,
  country: string,
  meter: string,
  region: string,
  value: Fixed,
): GameState {
  const here = state.factions[country]!
  const current = here.meters[meter]!
  const regions = { ...current.regions, [region]: value }
  const lowest = Math.min(...Object.values(regions))
  return {
    ...state,
    factions: {
      ...state.factions,
      [country]: {
        ...here,
        meters: { ...here.meters, [meter]: { ...current, value: lowest, regions } },
      },
    },
  }
}

/**
 * The regional meter with Aidmir's levers: suppression (+2 a month, 1% losses) and a slave rebellion at 0,
 * r1 rising to the dormant freeland and r2 to `r2To` (unowned land by default), each waiting a month, or six
 * with an army of north's in the region, and resetting its region to 30.
 */
export const REBELLION_METER: MeterRules = {
  ...REGIONAL_METER,
  inputs: [...REGIONAL_METER.inputs, { kind: 'suppression', amount: fixed(2), losses: percent(1) }],
  triggers: [{ kind: 'slaveRebellion', atMost: 0, causes: { r1: 'r1_rising', r2: 'r2_rising' } }],
}

export const R1_RISING: GreatRevoltRules = {
  id: 'r1_rising',
  to: 'freeland',
  waitMonths: 1,
  garrisonWaitMonths: 6,
  defectOneIn: 0,
  reset: { meter: 'grip', value: fixed(30), region: 'r1' },
}

export function rebellionRules(r2To: string | null = null): GameRules {
  const rules = withFaction(regionalRules(), 'north', 'masters', [REBELLION_METER], {}, [
    'freeland',
  ])
  const r2: GreatRevoltRules = {
    ...R1_RISING,
    id: 'r2_rising',
    to: r2To,
    reset: { meter: 'grip', value: fixed(30), region: 'r2' },
  }
  return { ...rules, factions: { ...rules.factions, causes: [R1_RISING, r2] } }
}

/**
 * Kush's caste rigidity as the spec gives it: 0-100, start 60, still; one band sliding over the whole range
 * (production +0% → +20%, tax +20% → +0%, stability +10 → −10), and each province holding at most 0.2% slaves
 * a point.
 */
export const CASTE_METER: MeterRules = {
  id: 'casteRigidity',
  min: 0,
  max: fixed(100),
  start: fixed(60),
  drift: 0,
  inputs: [],
  bands: [
    {
      from: 0,
      effects: [
        { stat: 'production', amount: 0, to: percent(20) },
        { stat: 'tax', amount: percent(20), to: 0 },
        { stat: 'stability.target', amount: fixed(10), to: fixed(-10) },
      ],
    },
  ],
  triggers: [{ kind: 'slaveCap', perPoint: percent(0.2) }],
}

/** North as a Kush kingdom of the castes. */
export const casteRules = (): GameRules =>
  withFaction(testRules(), 'north', 'castes', [CASTE_METER])

/**
 * North as Seirone, which burns coal: 0.05 a regiment a day and 0.5 an engineer regiment (standing in for
 * the Battle Engines, which fight at half attack in a shortage); +10% production and mobility when met,
 * −10% production below half.
 */
export const seironeRules = (base: GameRules = testRules()): GameRules => {
  const r = withFaction(base, 'north', 'seirone', [])
  return {
    ...r,
    factions: {
      ...r.factions,
      coal: {
        burners: ['seirone'],
        perRegiment: fixed(0.05),
        perUnit: { engineer: fixed(0.5) },
        production: percent(10),
        mobility: percent(10),
        shortBelow: percent(50),
        shortProduction: percent(-10),
        weakUnits: ['engineer'],
      },
    },
  }
}

/**
 * Seirone's Federation Dominance as the spec gives it: 0-100, start 50, drift −1; below 30 a member may leave
 * (2% a month); an allied member refuses a call below relation 50 or dominance 40, at −5.
 */
export const FEDERATION_METER: MeterRules = {
  id: 'federationDominance',
  min: 0,
  max: fixed(100),
  start: fixed(50),
  drift: fixed(-1),
  inputs: [],
  bands: [
    { from: 0, effects: [] },
    { from: fixed(30), effects: [] },
    { from: fixed(60), effects: [] },
    { from: fixed(90), effects: [] },
  ],
  triggers: [
    { kind: 'memberLeaves', below: fixed(30), chance: percent(2) },
    { kind: 'membersRefuse', belowRelation: fixed(50), below: fixed(40), change: fixed(-5) },
  ],
}

/**
 * A federation of north (Seirone, with Federation Dominance), south and east, a third country holding d
 * (capital d) of the federation faction; north–east starts at 40. `meter` replaces the dominance meter; `base`
 * the rules it starts from.
 */
export function federationRules(
  meter: MeterRules = FEDERATION_METER,
  base: GameRules = testRules(),
): GameRules {
  const r = withFaction(withFaction(base, 'east', 'federation', []), 'north', 'seirone', [
    meter,
  ]) as Mutable<GameRules>
  r.factions.of.south = 'federation'
  r.start.owners.d = 'east'
  r.start.capitals.east = 'd'
  r.start.dynasties.east = JSON.parse(JSON.stringify(r.start.dynasties.north))
  r.start.relations.federation = ['north', 'south', 'east']
  r.start.relations.value[pairKey('north', 'east')] = fixed(40)
  return r as GameRules
}

/**
 * Three Kush kingdoms: north (2 starting provinces, a and b; e and d unowned), south (c) and east (f, a new
 * east-region province bordering c). The coalition forms past 1.5× a player's starting provinces.
 */
export function kushRules(): GameRules {
  const r = withEast((x) => {
    x.provinces.push({
      key: 'f',
      terrain: 'plains',
      features: [],
      region: 'east',
      neighbors: ['c'],
      waters: [],
      seaZones: [],
      luxury: null,
    })
    x.provinces.find((p) => p.key === 'c')!.neighbors.push('f')
    x.start.owners.f = 'east'
    x.start.capitals.east = 'f'
    x.start.population.f = 10_000
    delete x.start.owners.e
    for (const c of ['north', 'south', 'east']) x.factions.of[c] = 'kush'
    x.factions.coalition = {
      faction: 'kush',
      growth: fixed(1.5),
      relation: -fixed(20),
      outsiderProvinces: 3,
    }
  }) as Mutable<GameRules>
  return r as GameRules
}

/**
 * Leon's Bond with Colonies as the spec gives it: 0-100, start 60, drift −0.5, covering its colonies (here the
 * east region) and scaling their manpower; below 20 each colony's revolt risk slides from +10% at 0; from 50
 * the colonies' production and luxuries slide from +10% to +25% at 100.
 */
export const BOND_METER: MeterRules = {
  id: 'bond',
  min: 0,
  max: fixed(100),
  start: fixed(60),
  drift: fixed(-0.5),
  covers: { regions: ['east'], manpower: true },
  inputs: [],
  bands: [
    { from: 0, effects: [{ stat: 'revolt.risk', amount: percent(10), to: 0 }] },
    { from: fixed(20), effects: [] },
    {
      from: fixed(50),
      effects: [
        { stat: 'production', amount: percent(10), to: percent(25) },
        { stat: 'luxuries', amount: percent(10), to: percent(25) },
      ],
    },
  ],
  triggers: [{ kind: 'coloniesRise', atMost: 0, cause: 'colonies_rising' }],
}

/** The colonies' great revolt: into the dormant free_colonies after 6 months, nobody defecting, the bond to 30. */
export const COLONIES_RISING: GreatRevoltRules = {
  id: 'colonies_rising',
  to: 'free_colonies',
  waitMonths: 6,
  garrisonWaitMonths: null,
  defectOneIn: 0,
  reset: { meter: 'bond', value: fixed(30) },
}

/**
 * North as Leon with the bond: its mainland a, b and e (west), its colony d (east, 150 000 people), and g, an
 * unowned plains province of 40 000 in the native region `wilds`, bordering only d. South keeps c. `edit`
 * changes the rules after.
 */
export function withColonies(edit: (rules: Mutable<GameRules>) => void = () => {}): GameRules {
  const base = withRules((r) => {
    r.provinces.push({
      key: 'g',
      terrain: 'plains',
      features: [],
      region: 'wilds',
      neighbors: ['d'],
      waters: [],
      seaZones: [],
      luxury: null,
    })
    r.provinces.find((p) => p.key === 'd')!.neighbors.push('g')
    r.start.owners.d = 'north'
    r.start.population.g = 40_000
  })
  const r = withFaction(base, 'north', 'leon', [BOND_METER], {}, [
    'free_colonies',
  ]) as Mutable<GameRules>
  r.factions.causes = [COLONIES_RISING]
  edit(r)
  return r as GameRules
}

/** `rules` with `country`'s heritage set to `effects` (its id `test`). */
export function withHeritage(
  rules: GameRules,
  country: string,
  effects: readonly HeritageEffect[],
): GameRules {
  return {
    ...rules,
    heritage: { of: { ...rules.heritage.of, [country]: { id: 'test', effects } } },
  }
}

/**
 * The test world with these needs a day per 1,000 people (classes left out want none), and a `market` building
 * (2,000 middle jobs, its province's needs served first).
 */
export function withNeeds(
  goods: Partial<Record<ClassId, number>>,
  luxuries: Partial<Record<ClassId, number>> = {},
): GameRules {
  const of = (needs: Partial<Record<ClassId, number>>) =>
    Object.fromEntries(CLASS_IDS.map((id) => [id, fixed(needs[id] ?? 0)])) as Record<ClassId, Fixed>
  return withRules((r) => {
    r.economy.classes.needs = { goods: of(goods), luxuries: of(luxuries) }
    r.buildings = [
      ...r.buildings,
      building('market', {
        effects: { marketShare: ONE },
        cost: [100, 50, 180],
        upkeep: 0.5,
        jobs: { middle: 2000 },
      }) as Mutable<BuildingRules>,
    ]
  })
}

/** `country` with `ledger` as its last month: what moods, stability and tax read. */
export function withLastMonth(state: GameState, country: string, ledger: Ledger): GameState {
  return editCountry(state, country, { lastMonth: ledger })
}

/** A building of the test world's kind, for a test's own rules. */
export function testBuilding(
  id: string,
  effects: Partial<BuildingEffects>,
  jobs: Partial<Record<JobClass, number>> = {},
): BuildingRules {
  return building(id, { effects, cost: [100, 50, 240], jobs })
}

/** `rules` with an infirmary (1,000 elites): plague deaths halved, +0.25% growth a year. */
export function withInfirmary(rules: GameRules): GameRules {
  return {
    ...rules,
    buildings: [
      ...rules.buildings,
      testBuilding(
        'infirmary',
        { plagueCut: percent(50), growth: percent(0.25) },
        { elites: 1000 },
      ),
    ],
  }
}
