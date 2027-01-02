import { encode } from 'fast-png'
import type { PackFiles } from './pack-files'
import type { ResearchFile, ResearchStartFile } from './research-content'
import type { HeritageFile } from './heritage-content'
import type { FactionsFile } from './faction-content'

// A tiny, valid content pack for tests: two countries, three land provinces in a row above one sea zone with
// a lake in the third, two regions, a full calendar, one wiki topic with one article. Only tests import it.

const MONTHS: readonly [string, number, string][] = [
  ['january', 31, 'January'],
  ['february', 28, 'February'],
  ['march', 31, 'March'],
  ['april', 30, 'April'],
  ['may', 31, 'May'],
  ['june', 30, 'June'],
  ['july', 31, 'July'],
  ['august', 31, 'August'],
  ['september', 30, 'September'],
  ['october', 31, 'October'],
  ['november', 30, 'November'],
  ['december', 31, 'December'],
]

export const TEST_CALENDAR = { months: MONTHS.map(([id, days]) => ({ id, days })) }

/** Each test province's color in the image. */
export const TEST_COLORS = {
  a: '#100000',
  b: '#200000',
  c: '#300000',
  s: '#000040',
  l: '#000080',
} as const

/**
 * The test map image, 15 x 10: land a, b and c side by side in rows 0-5 (5 pixels wide each), sea s in
 * rows 6-9, and a 3 x 3 lake l inside c (columns 11-13, rows 1-3). `paint` may change pixels first.
 */
export function testImage(
  paint?: (set: (x: number, y: number, color: string) => void) => void,
): Uint8Array {
  const width = 15
  const height = 10
  const data = new Uint8Array(width * height * 3)
  const set = (x: number, y: number, color: string) => {
    const value = Number.parseInt(color.slice(1), 16)
    const i = (y * width + x) * 3
    data[i] = value >> 16
    data[i + 1] = (value >> 8) & 0xff
    data[i + 2] = value & 0xff
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const land = x < 5 ? TEST_COLORS.a : x < 10 ? TEST_COLORS.b : TEST_COLORS.c
      set(x, y, y >= 6 ? TEST_COLORS.s : land)
    }
  }
  for (let y = 1; y <= 3; y++) for (let x = 11; x <= 13; x++) set(x, y, TEST_COLORS.l)
  paint?.(set)
  return encode({ width, height, data, channels: 3, depth: 8 })
}

interface TestProvince {
  id: string
  color: string
  kind: string
  terrain: string
  features: string[]
  region: string | null
  luxury?: string
}

export const TEST_PROVINCES: { provinces: TestProvince[] } = {
  provinces: [
    {
      id: 'a',
      color: TEST_COLORS.a,
      kind: 'land',
      terrain: 'plains',
      features: ['river'],
      region: 'west',
    },
    {
      id: 'b',
      color: TEST_COLORS.b,
      kind: 'land',
      terrain: 'hills',
      features: [],
      region: 'west',
    },
    {
      id: 'c',
      color: TEST_COLORS.c,
      kind: 'land',
      terrain: 'forest',
      features: [],
      region: 'east',
    },
    {
      id: 's',
      color: TEST_COLORS.s,
      kind: 'sea',
      terrain: 'sea',
      features: [],
      region: null,
    },
    {
      id: 'l',
      color: TEST_COLORS.l,
      kind: 'sea',
      terrain: 'sea',
      features: [],
      region: null,
    },
  ],
}

/** Two kinds of luxury, and no province with one unless a test gives it. */
export const TEST_LUXURIES = {
  guildPerDay: 15,
  kinds: [
    { id: 'spices', color: '#c06020' },
    { id: 'furs', color: '#705040' },
  ],
}

export const TEST_TERRAIN = {
  terrains: [
    { id: 'plains', color: '#9bbf6a', farming: 0 },
    { id: 'hills', color: '#a89060', farming: -15 },
    { id: 'forest', color: '#3f7f3f', farming: -30 },
    { id: 'mountains', color: '#8a8a8a', farming: -30 },
    { id: 'desert', color: '#d8c27a', farming: -100 },
    { id: 'sea', color: '#2f5f8f', farming: 0 },
  ],
  features: [
    { id: 'river', farming: 50 },
    { id: 'shore', farming: -30 },
    { id: 'cold', farming: -30 },
    { id: 'tropical', farming: 40 },
    { id: 'minerals', farming: 0 },
  ],
}

export const TEST_ECONOMY = {
  classes: {
    noblesPercent: 3,
    perPopulation: 1000,
    taxPerMonth: {
      slaves: 0.008,
      serfs: 0.01,
      lowWage: 0.025,
      middle: 0.1,
      elites: 0.3,
      nobles: 0.3,
    },
    hiringPercent: { lowWage: 25, middle: 10, elites: 5 },
    needsPerDay: {
      goods: {} as Record<string, number>,
      luxuries: { middle: 0.1, elites: 0.2, nobles: 0.33 } as Record<string, number>,
    },
  },
  market: { goldPercent: 20, goodsValue: 2.7, luxuriesValue: 0.025 },
  corruption: { basePercent: 20, cutPercentPerInfrastructure: 10, maxPercent: 90 },
  food: { base: 2, perInfrastructure: 1, eatenPerPopulation: 50000, storeDays: 180 },
  harvests: [
    { id: 'bountiful', percent: 20, chance: 20 },
    { id: 'normal', percent: 0, chance: 65 },
    { id: 'poor', percent: -20, chance: 15 },
  ],
  minerals: { perInfrastructure: 1 },
  goods: { perInfrastructure: 1 },
  population: { growthPercent: 1, surplusBonusPercent: 0.5, moveAwayPercent: 2, deathsPercent: 2 },
  start: {
    gold: 100,
    goods: 100,
    minerals: 0,
    equipment: 0,
    equipmentUpkeepMonths: 0,
    foodDays: 90,
  },
}

export const TEST_BUILDINGS = {
  infrastructure: { baseSlots: 4, maxLevel: 5, goldPerLevel: 50, goodsPerLevel: 20, days: 180 },
  construction: { goodsPerSpeed: 10 },
  buildings: [
    {
      id: 'royal_palace',
      where: { capital: true } as Record<string, unknown>,
      effects: { taxPercent: 20, corruptionCutPercent: 50 } as Record<string, unknown>,
      cost: { gold: 200, goods: 100, days: 365 },
    } as Record<string, unknown>,
    {
      id: 'farm',
      where: { notTerrains: ['desert'], notFeatures: ['shore'] } as Record<string, unknown>,
      stackable: true,
      effects: { foodPercent: 50 } as Record<string, unknown>,
      inTerrain: { mountains: { foodPercent: 30 } },
      cost: { gold: 50, goods: 40, days: 120 },
    } as Record<string, unknown>,
    {
      id: 'merchant_guild',
      where: { capital: true } as Record<string, unknown>,
      effects: { merchants: 2, tariffPercent: 20, tradeGrowthPercent: 20 } as Record<
        string,
        unknown
      >,
      cost: { gold: 100, goods: 50, days: 180 },
      upkeepGoldPerMonth: 0.5,
    } as Record<string, unknown>,
    {
      id: 'trading_port',
      where: { features: ['shore'] } as Record<string, unknown>,
      effects: { merchants: 1, port: true } as Record<string, unknown>,
      cost: { gold: 80, goods: 40, days: 150 },
      upkeepGoldPerMonth: 0.5,
    } as Record<string, unknown>,
    {
      id: 'barrack',
      effects: { trainingCutPercent: { infantry: 20 } } as Record<string, unknown>,
      cost: { gold: 60, goods: 30, days: 120 },
      upkeepGoldPerMonth: 0.5,
    } as Record<string, unknown>,
    {
      id: 'fortress',
      effects: { fortress: { defensePercent: 20 } } as Record<string, unknown>,
      cost: { gold: 150, goods: 60, days: 360 },
      upkeepGoldPerMonth: 2,
    } as Record<string, unknown>,
  ],
}

/** A small set of units: one of each kind the tests need. */
export const TEST_UNITS: {
  classes: Record<string, Record<string, number>>
  special: Record<string, number>
  units: Record<string, unknown>[]
  terrain: Record<string, unknown>[]
} = {
  classes: {
    base: {
      attack: 2,
      defense: 2,
      mobility: 4,
      morale: 1,
      gold: 10,
      equipment: 0,
      equipmentUpkeep: 0,
      upkeep: 0.2,
      trainMonths: 1,
    },
    lightInfantry: {
      attack: 6,
      defense: 4,
      mobility: 5,
      morale: 2,
      gold: 20,
      equipment: 0,
      equipmentUpkeep: 0,
      upkeep: 0.5,
      trainMonths: 3,
    },
    auxiliary: {
      attack: 2,
      defense: 2,
      mobility: 4,
      morale: 1.5,
      gold: 25,
      equipment: 5,
      equipmentUpkeep: 5,
      upkeep: 0.6,
      trainMonths: 3,
    },
    heavyInfantry: {
      attack: 8,
      defense: 8,
      mobility: 3,
      morale: 3,
      gold: 40,
      equipment: 10,
      equipmentUpkeep: 10,
      upkeep: 1,
      trainMonths: 6,
    },
    lightCavalry: {
      attack: 5,
      defense: 3,
      mobility: 8,
      morale: 2,
      gold: 35,
      equipment: 0,
      equipmentUpkeep: 0,
      upkeep: 0.8,
      trainMonths: 4,
    },
    heavyCavalry: {
      attack: 10,
      defense: 7,
      mobility: 5,
      morale: 3,
      gold: 60,
      equipment: 15,
      equipmentUpkeep: 15,
      upkeep: 1.5,
      trainMonths: 8,
    },
  },
  special: { attackPercent: 15, defensePercent: 15, costPercent: 20 },
  units: [
    { id: 'levy', class: 'base', tags: ['infantry', 'base'] },
    {
      id: 'spear',
      class: 'lightInfantry',
      tags: ['infantry', 'light_infantry'],
      strongAgainst: ['cavalry'],
    },
    { id: 'rider', class: 'lightCavalry', tags: ['cavalry', 'light_cavalry'] },
    { id: 'engine', class: 'heavyCavalry', tags: ['cavalry', 'shock', 'artillery', 'battlemage'] },
    { id: 'rebels', class: 'base', tags: ['infantry', 'base'] },
  ],
  terrain: [{ where: 'hills', who: { tag: 'cavalry' }, attack: -20, defense: -20 }],
}

export const TEST_ROSTERS = {
  rosters: [
    { id: 'test', units: ['levy', 'spear', 'rider'] },
    { id: 'rebels', units: ['rebels'] },
  ],
}

/** North's standing army in its capital; south has none. */
export const TEST_ARMIES: { armies: Record<string, unknown>[] } = {
  armies: [{ country: 'north', province: 'a', regiments: { levy: 2, spear: 1 } }],
}

/** North's standing fleet of two caravels, home at a; south has none. */
export const TEST_FLEETS: { fleets: Record<string, unknown>[] } = {
  fleets: [{ country: 'north', port: 'a', ships: { caravel: 2 } }],
}

/** The base game's military values. */
export const TEST_MILITARY = {
  regimentSize: 1000,
  minorRoster: 'test',
  movement: {
    daysBase: 50,
    terrainCost: { plains: 1, desert: 1.25, hills: 1.5, forest: 1.5, mountains: 2 },
    infrastructurePercentPerLevel: 5,
  },
  supply: {
    base: 5,
    perInfrastructure: 1,
    ownLand: 2,
    desert: 0.5,
    coldWinter: 0.5,
    winterMonths: [12, 1, 2],
  },
  attrition: { percentPerTenOver: 1, desertPercent: 1, percentPerTenShort: 1 },
  food: { perSoldiers: 5000, perDay: 0.15 },
  shortage: { percentPerTen: 5 },
  equipmentShortage: { strengthAtNonePercent: 50 },
  refillPercentPerMonth: 10,
  moraleRecovery: { friendlyPercent: 10, elsewherePercent: 5 },
  moraleScale: 10,
  auxiliaryCaps: { attackPercent: 25, mobilityPercent: 25, foodPercent: 50 },
  commanders: {
    candidates: 3,
    statChances: [25, 25, 20, 15, 10, 5],
    ageMin: 20,
    ageMax: 35,
    salaryPerPoint: 0.5,
    death: { basePercent: 2, fromAge: 50, percentPerYear: 1 },
    retire: { fromAge: 55, percent: 10 },
  },
  mercenaries: { costMultiplier: 1.5, upkeepMultiplier: 1.5, noticeDays: 30 },
  battle: {
    dice: [0.75, 0.85, 1, 1, 1.15, 1.25],
    lossPercent: 1.5,
    ratioLimit: 3,
    eliteLossCutPercent: 20,
    commanderPercentPerPoint: 10,
    moralePenalty: 0.5,
    matchupPercent: { strong: 25, weak: 25 },
    moraleDrain: 1,
    moraleDamage: {
      artillery: { points: 0.5 },
      battlemage: { points: 0.3 },
      shock: { points: 1, days: 3 },
    } as Record<string, { points: number; days?: number }>,
    extraDamage: { elite: 0.5, base: 2 },
    annihilate: { withinDays: 2, belowPercent: 10 },
    attackMoralePercent: 25,
  },
  rebels: {
    roster: 'rebels',
    peoplePerRegiment: 10000,
    beaten: { localStability: 5, months: 12 },
  },
  war: {
    claims: {
      below: 30,
      gold: 20,
      goldPerPoint: 2,
      powerPerDay: 0.25,
      months: 3,
      pointsPerMonth: 5,
      years: 5,
    },
    declare: { below: 30, power: 20, noClaimStability: -20 },
    joining: {
      relationshipOffset: -50,
      defensivePact: 20,
      otherSide: -50,
      refusedRelationship: -30,
    },
    siege: {
      occupyDays: 10,
      fortressDays: 60,
      minDays: 10,
      cutPercent: { engine: 25 } as Record<string, number>,
    },
    weights: {
      perPeople: 100_000,
      infrastructurePercent: 25,
      perBuilding: 0.5,
      capitalTimes: 2,
      min: 0.5,
    },
    support: {
      start: 100,
      fatigue: { stabilityPerPoint: 0.2, taxPercentPerPoint: 0.2, fadePerMonth: 5 },
      timeLoss: 0.5,
      casualtyLossPerPercent: 1,
      occupationLossPerPercent: 0.1,
      occupationDoubleAbove: 50,
      winningAt: 25,
      winningLossPercent: 50,
      battle: 1,
      termsAt: 50,
    },
    battlePoints: { won: 1, annihilated: 3 },
    peace: {
      opensAt: 50,
      stalemateYears: 5,
      stalemateBand: 10,
      capitulateAt: 100,
      termYears: 4,
      askAgainMonths: 6,
      provinceCostTimes: 2,
    },
    terms: {
      reparations: { cost: 15, taxPercent: 10 },
      guaranteedTrade: { cost: 10 },
      humiliation: { cost: 15, stability: -20 },
      ransomPerPoint: 10,
    },
    acceptance: { armiesStand: -10, armiesStandPercent: 50, capitalHeld: 10 },
    capturePercent: 50,
    cores: {
      integration: {
        afterYears: 5,
        peoplePerGold: 2000,
        minGold: 25,
        baseMonths: 12,
        peoplePerMonth: 25000,
      },
      taxPercent: -50,
      manpowerPercent: -50,
      localStability: -10,
      wholeRegions: ['east'],
    },
    breakawayMonths: 6,
    truceYears: 5,
  },
}

/** The scenario's historical claims: south's on north's west. */
export const TEST_CLAIMS: { historical: Record<string, unknown>[] } = {
  historical: [{ country: 'south', on: 'north', region: 'west' }],
}

/** The base game's trade values. */
export const TEST_TRADE = {
  values: { food: 0.05, goods: 1, minerals: 0.1, equipment: 0.2, luxuries: 0.1, coal: 0.2 },
  merchantGoldPerMonth: 15,
  tariffPercent: 10,
  open: { monthsOfTax: 1, minGold: 10, domesticPercent: 50, editPercent: 50 },
  relationship: { start: 20, growth: 1, growthPerMore: 0.5, decline: 1, customsUnionPercent: 50 },
  acceptBelow: 30,
  food: { spareAboveDays: 60, wantedUpToDays: 90, reserveMonthsOfTax: 1 },
  stocks: {
    minerals: { wantDays: 90, spareDays: 180 },
    coal: { wantDays: 90, spareDays: 180 },
    goods: { wantDays: 90, wantPlus: 200, spareDays: 180, sparePlus: 1000 },
    equipment: { wantMonths: 12, wantPlus: 500, spareMonths: 36, sparePlus: 500 },
  },
  prices: {
    empty: 2,
    wanted: 1,
    spare: 0.75,
    glut: 0.5,
    food: { wantDays: 90, spareDays: 180 },
    luxuriesGlut: 2,
  },
  reserveMonthsOfTax: 1,
  luxuries: { rareWeight: 1.5, rarePricePercent: 50, variety: { stability: 1, taxPercent: 1 } },
  large: { provinces: 25, percent: 25, friendlyFrom: 60 },
  domestic: { taxPercent: 5, merchantGoldPerMonth: 15 },
}

export const TEST_GOVERNMENT = {
  taxLevels: [
    { id: 'very_low', taxPercent: -40, stability: 20 },
    { id: 'low', taxPercent: -20, stability: 10 },
    { id: 'moderate', taxPercent: 0, stability: 0 },
    { id: 'high', taxPercent: 20, stability: -10 },
    { id: 'very_high', taxPercent: 40, stability: -20 },
  ],
  startTaxLevel: 'moderate',
  stability: {
    base: 50,
    movePerMonth: 2,
    negativeTreasury: -10,
    harvests: { bountiful: 5, poor: -5 },
    effectPercentPerPoint: 0.4,
  },
  localStability: { foodShortfall: -20 },
  revolt: { threshold: 30, riskPercentPerPoint: 0.5 },
  contentment: { happy: 10, unhappy: -20, happyTaxPercent: 10 },
  manpower: {
    basePercent: 5,
    percentPerPoint: 0.1,
    minPercent: 1,
    maxPercent: 10,
    refillMonths: 120,
  },
}

export const TEST_ADVISORS: {
  types: {
    id: string
    stabilityPerStat?: number
    taxPercentPerStat?: number
    corruptionCutPercentPerStat?: number
    powerPercentPerStat?: number
    tradePercentPerStat?: number
  }[]
  candidatesPerType: number
  statChances: number[]
  salaryPerStat: number
  names: { given: string[]; family: string[] }
} = {
  types: [
    { id: 'interior', stabilityPerStat: 2 },
    { id: 'treasury', taxPercentPerStat: 2 },
    { id: 'justice', corruptionCutPercentPerStat: 4 },
  ],
  candidatesPerType: 3,
  statChances: [30, 30, 20, 15, 5],
  salaryPerStat: 1,
  names: { given: ['aldo', 'mira', 'teodor'], family: ['venn', 'harrow', 'pell'] },
}

export const TEST_EVENTS_CONFIG = {
  oneInDays: 150,
  minMonthOfTaxGold: 10,
  revolt: { localStability: -20, months: 6 },
  spreadDelayDays: 30,
}

/** One country event with a gamble, one province event. Loose types, so tests can break them. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const TEST_EVENTS: { events: any[] } = {
  events: [
    {
      id: 'test_country',
      scope: 'country',
      weight: 1,
      cooldownMonths: 12,
      conditions: [],
      default: 'free',
      options: [
        { id: 'free', effects: [] },
        {
          id: 'pay',
          effects: [
            { kind: 'gold', months: -1 },
            {
              kind: 'gamble',
              outcomes: [
                { id: 'calm', chance: 50, effects: [{ kind: 'stability', points: 3 }] },
                { id: 'rising', chance: 50, effects: [{ kind: 'revolt' }] },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'test_province',
      scope: 'province',
      weight: 1,
      cooldownMonths: 12,
      conditions: [],
      default: 'ignore',
      options: [
        { id: 'help', effects: [{ kind: 'food', days: -30, of: 'province' }] },
        {
          id: 'ignore',
          effects: [
            { kind: 'population', percent: -3 },
            { kind: 'stability', points: -5 },
          ],
        },
      ],
    },
    {
      id: 'marriage_offer',
      scope: 'country',
      weight: 0,
      cooldownMonths: 0,
      conditions: [],
      default: 'wealthy',
      options: [
        {
          id: 'wealthy',
          effects: [
            { kind: 'marry', match: 0 },
            { kind: 'gold', months: 2 },
          ],
        },
        {
          id: 'loved',
          effects: [
            { kind: 'marry', match: 1 },
            { kind: 'stability', points: 5 },
          ],
        },
        { id: 'not_yet', effects: [] },
      ],
    },
    {
      id: 'nature_shows',
      scope: 'country',
      weight: 0,
      cooldownMonths: 0,
      conditions: [],
      default: 'accept',
      options: [
        { id: 'accept', effects: [] },
        { id: 'monastery', effects: [{ kind: 'plot', plot: 'monastery' }] },
        { id: 'accident', effects: [{ kind: 'plot', plot: 'accident' }] },
      ],
    },
  ],
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const TEST_DECISIONS: { decisions: any[] } = {
  decisions: [
    {
      id: 'royal_festival',
      conditions: [],
      cooldownMonths: 60,
      effects: [
        { kind: 'gold', months: -3 },
        { kind: 'modifier', modifier: 'stabilityTarget', amount: 10, months: 12, on: 'country' },
      ],
    },
  ],
}

export const TEST_REGIONS = { regions: [{ id: 'west' }, { id: 'east' }] }

export const TEST_SCENARIO = {
  startDate: { year: 149, month: 1, day: 1 },
  defaultCountry: 'north',
  stars: { north: 2 } as Record<string, number>,
  owners: { a: 'north', b: 'north', c: 'south' },
  capitals: { north: 'a', south: 'c' },
  population: { a: 150000, b: 100000, c: 75000 } as Record<string, number>,
  infrastructure: { a: 5, c: 5 } as Record<string, number>,
  buildings: { a: ['royal_palace'], c: ['royal_palace'] } as Record<string, string[]>,
}

/** Four traits whose odds add up to 1 (2 + 4 + 8 + 8). */
export const TEST_TRAITS = {
  traits: [
    { id: 'pious', oneIn: 2, stability: 10 },
    { id: 'dissolute', oneIn: 4, corruption: 5 },
    { id: 'engineer', oneIn: 8, production: 10 },
    { id: 'tyrant', oneIn: 8, stability: -10, corruption: 10, diplomacy: -20 },
  ] as { id: string; oneIn: number; [effect: string]: number | string }[],
}

/** The base game's values, but no deaths or births, so UI tests that run the clock meet no family pop-up. */
export const TEST_DYNASTY = {
  cultures: {
    test: {
      male: ['bert', 'carl', 'emil', 'finn', 'gus'],
      female: ['anna', 'dora', 'eva', 'fay', 'gia'],
    },
  } as Record<string, { male: string[]; female: string[] }>,
  deathPercentByAge: [
    { from: 0, percent: 0 },
    { from: 40, percent: 0 },
  ],
  childDeathPercent: 0,
  birth: { percent: 0, motherFrom: 18, motherTo: 45 },
  revealAge: 13,
  adultAge: 16,
  regencyStability: -5,
  crisis: { stabilityTarget: -20, months: 24, age: [25, 50] },
  electionAge: [45, 60],
  heirCost: { passOver: -10, daughter: -15 },
  announced: ['north'],
  chronicleLength: 20,
  marriage: { event: 'marriage_offer', delayMonths: 6, retryMonths: 12, age: [16, 30], matches: 2 },
  natureShows: {
    event: 'nature_shows',
    traits: ['dissolute', 'tyrant'],
  },
  /** The base game's plots. Loose types, so tests can break them. */
  plots: [
    {
      id: 'monastery',
      target: 'child',
      effects: [
        { kind: 'gold', months: -3 },
        { kind: 'stability', points: -5 },
        { kind: 'leaveFamily' },
      ],
    },
    {
      id: 'accident',
      target: 'child',
      cooldownYears: 5,
      effects: [
        { kind: 'gold', months: -1 },
        {
          kind: 'gamble',
          outcomes: [
            { id: 'dies', chance: 67, effects: [{ kind: 'dies' }] },
            {
              id: 'exposed',
              chance: 33,
              effects: [
                { kind: 'stability', points: -20 },
                { kind: 'gold', months: -3 },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'abdication',
      target: 'ruler',
      effects: [
        { kind: 'gold', months: -6 },
        { kind: 'stability', points: -10 },
        { kind: 'leaveFamily' },
      ],
    },
    {
      id: 'illness',
      target: 'ruler',
      cooldownYears: 5,
      effects: [
        { kind: 'gold', months: -2 },
        {
          kind: 'gamble',
          outcomes: [
            { id: 'dies', chance: 67, effects: [{ kind: 'dies' }] },
            {
              id: 'exposed',
              chance: 33,
              effects: [
                { kind: 'stability', points: -25 },
                { kind: 'gold', months: -6 },
              ],
            },
          ],
        },
      ],
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ] as { id: string; target: string; cooldownYears?: number; effects: any[] }[],
}

/** The base game's diplomacy values. */
export const TEST_DIPLOMACY = {
  power: { cap: 100, start: 50, perDay: 0.5, embassyPercent: 5 },
  driftPerMonth: 1,
  relationAction: { powerPerDay: 0.5, pointsPerDay: 0.25 },
  insult: { cost: 20, points: 20, blockMonths: 6, againMonths: 12 },
  embassyDiscountPercent: 25,
  treaties: {
    embassy: { cost: 30, threshold: 50 },
    nonAggression: { cost: 20, threshold: 50, embassy: true, years: 4 },
    defensivePact: { cost: 30, threshold: 60, embassy: true },
    customsUnion: { cost: 30, threshold: 60, embassy: true },
    alliance: { cost: 50, threshold: 80, embassy: true },
    royalMarriage: { cost: 20, threshold: 60, embassy: true },
  },
  customsUnionBreaksBelow: 50,
  royalMarriageBaseline: 15,
  embargo: { cost: 10, below: 30 },
  breaking: { partner: -30, others: -5 },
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

/** North and south in factions of their own, neutral to each other; no federation. */
export const TEST_RELATIONS: {
  factions: Record<string, string[]>
  values: { friendly: number; neutral: number; hostile: number }
  attitudes: { between: [string, string]; attitude: 'friendly' | 'neutral' | 'hostile' }[]
  pairs: { between: [string, string]; value: number }[]
  federation: string | null
} = {
  factions: { north_f: ['north'], south_f: ['south'] },
  values: { friendly: 70, neutral: 50, hostile: 20 },
  attitudes: [],
  pairs: [],
  federation: null,
}

export const TEST_DYNASTIES = {
  dynasties: {
    north: {
      house: 'testhouse' as string | undefined,
      ruler: {
        given: 'anna',
        sex: 'female',
        age: 40,
        regnal: 2,
        trait: 'pious' as string | undefined,
      },
      spouse: { given: 'bert', age: 42 } as { given: string; age: number } | undefined,
      children: [
        { given: 'carl', sex: 'male', age: 15 },
        { given: 'dora', sex: 'female', age: 12 },
        { given: 'emil', sex: 'male', age: 8 },
      ] as { given: string; sex: string; age: number }[] | undefined,
    },
  },
}

export const TEST_DIFFICULTY = {
  levels: [
    { id: 'novice', productionPercent: 20 },
    { id: 'journeyman', productionPercent: 0 },
    { id: 'master', productionPercent: -20 },
  ],
  default: 'journeyman',
  start: {
    smallProvinces: 1,
    unfriendlyBelow: 40,
    strongerTimes: 2,
    foodSurplusPercent: 110,
    names: 3,
  },
}

const ENGLISH = [
  'language:',
  '  name: English',
  'difficulty:',
  '  novice:',
  '    name: Novice',
  '  journeyman:',
  '    name: Journeyman',
  '  master:',
  '    name: Master',
  'date:',
  '  format: "{day} {month} {year}"',
  'calendar:',
  '  month:',
  ...MONTHS.map(([id, , name]) => `    ${id}: ${name}`),
  'country:',
  '  north: { name: Northmark }',
  '  south: { name: Southvale }',
  '  rebelland: { name: Rebelland }',
  'province:',
  '  a: { name: Alder }',
  '  b: { name: Brook }',
  '  c: { name: Cairn }',
  '  s: { name: Grey Sea }',
  '  l: { name: Still Lake }',
  'region:',
  '  west: { name: West Reach }',
  '  east: { name: East March }',
  'terrain:',
  '  plains: { name: Plains }',
  '  hills: { name: Hills }',
  '  forest: { name: Forest }',
  '  mountains: { name: Mountains }',
  '  desert: { name: Desert }',
  '  sea: { name: Sea }',
  'feature:',
  '  river: { name: River }',
  '  shore: { name: Shore }',
  '  cold: { name: Cold }',
  '  tropical: { name: Tropical }',
  '  minerals: { name: Minerals }',
  'faction:',
  '  testers: { name: Testers }',
  'meter:',
  "  mood: { name: Mood, band: { '0': Gloomy, '1': Cheerful } }",
  'greatRevolt:',
  '  uprising: { name: The Uprising }',
  'research:',
  '  category: { production: Production, military: Military, government: Government, commerce: Commerce }',
  '  crop_rotation: { name: Crop Rotation }',
  '  revision_of_succession_law: { name: Revision of Succession Law }',
  '  secret_rig: { name: Secret Rig }',
  '  workshop_methods: { name: Workshop Methods }',
  '  master_artisans: { name: Master Artisans }',
  '  families: { name: Families }',
  '  harbor: { name: Harbor }',
  'building:',
  '  royal_palace: { name: Royal palace, effect: Tax up, where: Capital }',
  '  farm: { name: Farm, effect: Food up, where: Anywhere }',
  '  merchant_guild: { name: Merchant guild, effect: Merchants, where: Capital }',
  '  trading_port: { name: Trading port, effect: A merchant, where: Shore }',
  '  barrack: { name: Barrack, effect: Faster infantry, where: Anywhere }',
  '  fortress: { name: Fortress, effect: Defense up, where: Anywhere }',
  'harvest:',
  '  bountiful: { name: Bountiful }',
  '  normal: { name: Normal }',
  '  poor: { name: Poor }',
  'taxLevel:',
  '  very_low: { name: Very low }',
  '  low: { name: Low }',
  '  moderate: { name: Moderate }',
  '  high: { name: High }',
  '  very_high: { name: Very high }',
  'advisor:',
  "  interior: { name: Chief of interior, bonus: 'Stability target +{stability}' }",
  "  treasury: { name: Chief of treasury, bonus: 'Tax +{tax}%' }",
  "  justice: { name: Chief of justice, bonus: 'Corruption -{corruption}%' }",
  "  exterior: { name: Chief of exterior, bonus: 'Diplomatic power +{power}%' }",
  "  commerce: { name: Chief of commerce, bonus: 'Trade income +{trade}%' }",
  'advisorName:',
  '  given: { aldo: Aldo, mira: Mira, teodor: Teodor }',
  '  family: { venn: Venn, harrow: Harrow, pell: Pell }',
  'event:',
  '  test_country:',
  '    title: Trouble',
  '    text: Something stirs.',
  '    option: { free: Let it be, pay: Pay them off }',
  '    outcome: { calm: All is calm., rising: They rise. }',
  '  test_province:',
  '    title: Hunger in {province}',
  '    text: The granaries are empty.',
  '    option: { help: Send food, ignore: Ignore it }',
  '  marriage_offer:',
  '    title: A match',
  '    text: The court proposes a match.',
  '    option: { wealthy: The wealthy match, loved: The loved match, not_yet: Not yet }',
  '  nature_shows:',
  '    title: His nature shows',
  '    text: The heir has turned 13.',
  '    option: { accept: Accept him, monastery: A monastery, accident: An accident }',
  'decision:',
  '  royal_festival: { name: Hold a royal festival, text: A feast for the realm. }',
  'treaty:',
  '  embassy: { name: Embassy }',
  '  nonAggression: { name: Non-aggression pact }',
  '  defensivePact: { name: Defensive pact }',
  '  customsUnion: { name: Customs union }',
  '  alliance: { name: Alliance }',
  '  royalMarriage: { name: Royal marriage }',
  '  embargo: { name: Embargo }',
  'trade:',
  '  good:',
  '    food: { name: Food }',
  '    goods: { name: Consumer goods }',
  '    minerals: { name: Minerals }',
  '    equipment: { name: Equipment }',
  '    luxuries: { name: Luxuries }',
  '    coal: { name: Coal }',
  'unit:',
  '    levy: { name: Levies }',
  '    spear: { name: Spearmen }',
  '    rider: { name: Riders }',
  '    engine: { name: Engines }',
  '    rebels: { name: Rebels }',
  '    hero: { name: Heroes }',
  '    ranger: { name: Rangers }',
  'roster:',
  '    test: { name: Test roster }',
  '    rebels: { name: Rebels }',
  'unitTag:',
  '    cavalry: { name: cavalry }',
  'trait:',
  '  pious: { name: Pious }',
  '  dissolute: { name: Dissolute }',
  '  engineer: { name: Engineer }',
  '  tyrant: { name: Tyrant }',
  'name:',
  '  given: { bert: Bert, carl: Carl, emil: Emil, finn: Finn, gus: Gus, anna: Anna, dora: Dora, eva: Eva, fay: Fay, gia: Gia }',
  '  house: { testhouse: Testhouse }',
  'plot:',
  '  monastery: { name: Monastery, button: Monastery }',
  '  accident:',
  '    name: An accident',
  '    button: Accident',
  '    outcome: { dies: It worked., exposed: It came out. }',
  '  abdication: { name: Abdication, button: Abdication }',
  '  illness:',
  '    name: An illness',
  '    button: Illness',
  '    outcome: { dies: It worked., exposed: It came out. }',
  'wiki:',
  '  topic:',
  '    basics: Basics',
  'heritage:',
  '  exiles: { name: Exiles, description: They came from afar. }',
  'luxury:',
  '  spices: { name: Spices }',
  '  furs: { name: Furs }',
  '',
].join('\n')

const ARTICLE = [
  '---',
  'title: Introduction',
  'topic: basics',
  'order: 1',
  '---',
  '',
  'Hello.',
  '',
].join('\n')

/** The base game's ships. */
export const TEST_SHIPS = {
  ships: {
    caravel: {
      attack: 3,
      defense: 3,
      hull: 20,
      speed: 8,
      morale: 2,
      cost: {
        gold: 20,
        goods: 10,
        days: 90,
      },
      crew: 100,
      equipment: 5,
      upkeep: {
        gold: 0.5,
        food: 0.2,
      },
      cargoUpkeep: 0.1,
      cargo: 1,
      deepWater: true,
    },
    carrack: {
      attack: 8,
      defense: 6,
      hull: 50,
      speed: 5,
      morale: 3,
      cost: {
        gold: 60,
        goods: 30,
        days: 180,
      },
      crew: 250,
      equipment: 15,
      upkeep: {
        gold: 1.5,
        food: 0.5,
      },
      cargoUpkeep: 0.3,
      cargo: 2,
      terrain: {
        deep: {
          attackPercent: 10,
          defensePercent: 10,
        },
      },
      deepWater: true,
    },
    galley: {
      attack: 5,
      defense: 3,
      hull: 25,
      speed: 7,
      morale: 2,
      cost: {
        gold: 15,
        goods: 8,
        days: 60,
      },
      crew: 200,
      equipment: 5,
      upkeep: {
        gold: 0.4,
        food: 0.3,
      },
      cargo: 0,
      terrain: {
        coastal: {
          attackPercent: 50,
        },
      },
      deepWater: false,
    },
    galleon: {
      attack: 8,
      defense: 4,
      hull: 35,
      speed: 6,
      morale: 3,
      cost: { gold: 40, goods: 20, days: 120 },
      crew: 200,
      equipment: 10,
      upkeep: { gold: 1, food: 0.4 },
      cargoUpkeep: 0.2,
      cargo: 1,
      deepWater: true,
      attackPercent: 100,
      unlock: 'ship.galleon',
    },
  },
  carrackRule: {
    extraDamagePercent: 50,
  },
}

/** A small research tree: a Production line, the law, and a project only the south sees. */
export const TEST_RESEARCH: ResearchFile = {
  points: { boostPercent: 50, goldPerBoostedPoint: 0.1, furtherUniversityPercent: 80 },
  levels: { firstCost: 6000, costGrowthPercent: 50 },
  caps: {},
  lines: [
    {
      id: 'crop_rotation',
      category: 'production',
      levels: 3,
      effects: [{ stat: 'building.farm.efficiency', percent: 10 }],
    },
  ],
  projects: [
    {
      id: 'revision_of_succession_law',
      category: 'government',
      cost: 9000,
      effects: [{ unlock: 'heir.daughter' }],
    },
    {
      id: 'secret_rig',
      category: 'production',
      cost: 6000,
      effects: [{ stat: 'shipyard.speed', percent: 10 }],
      countries: ['south'],
    },
  ],
}

/** North of faction `testers`; `rebelland` dormant. */
export const TEST_COUNTRIES: {
  countries: {
    id: string
    color: string
    playable: boolean
    government: string
    culture?: string
    roster: string
    faction?: string
    dormant?: boolean
  }[]
} = {
  countries: [
    {
      id: 'north',
      color: '#112233',
      playable: true,
      government: 'kingdom',
      culture: 'test',
      roster: 'test',
      faction: 'testers',
    },
    { id: 'south', color: '#445566', playable: false, government: 'none', roster: 'test' },
    {
      id: 'rebelland',
      color: '#778899',
      playable: false,
      government: 'none',
      roster: 'test',
      dormant: true,
    },
  ],
}

/** The testers' one meter, `mood`, and one great revolt into rebelland. */
export const TEST_FACTIONS: FactionsFile = {
  factions: [
    {
      id: 'testers',
      meters: [
        {
          id: 'mood',
          min: 0,
          max: 100,
          start: 50,
          drift: -1,
          inputs: [],
          bands: [
            { from: 0, effects: [{ stat: 'stability.target', add: -5 }] },
            { from: 50, effects: [{ stat: 'army.attack', percent: 0, to: 10 }] },
          ],
          triggers: [{ kind: 'civilWar', below: 10, cause: 'uprising' }],
        },
      ],
    },
  ],
  raidsAtPeace: [],
  peaceRaidRelation: 2,
  causes: [
    {
      id: 'uprising',
      to: 'rebelland',
      waitMonths: 6,
      defectOneIn: 3,
      reset: { meter: 'mood', value: 50 },
    },
  ],
  slaves: {
    factions: ['testers'],
    laborPercent: 50,
    conquest: [],
    stability: [],
  },
  coal: {
    burners: [],
    perRegiment: 0,
    perUnit: {},
    productionPercent: 0,
    mobilityPercent: 0,
    shortBelowPercent: 0,
    shortProductionPercent: 0,
    weakUnits: [],
  },
}

export const TEST_RESEARCH_START: ResearchStartFile = { finished: { north: [] } }

/** One heritage with no effects, so the pack's rules stay the plain ones. */
export const TEST_HERITAGE: HeritageFile = {
  heritages: [{ id: 'exiles', countries: ['south'], effects: [] }],
}

/** The base game's navy values. */
export const TEST_NAVY = {
  movement: 50,
  range: {
    days: 60,
    penaltyPercent: 50,
  },
  repair: {
    perMonthPercent: 10,
  },
  moraleRecovery: {
    portPercent: 10,
    seaPercent: 5,
  },
  refitDays: 30,
  cargoPerGold: 5,
  startingCargo: {
    caravel: 4,
    carrack: 0,
  },
  portCapacity: 25,
  admirals: {
    candidates: 3,
    ageMin: 20,
    ageMax: 35,
    salaryPerPoint: 0.5,
    bonusPerPointPercent: 10,
  },
  operations: { patrolStayDays: 10, raidPercent: 20 },
  pirates: {
    spawnBelowDominance: 50,
    spawnPercent: 5,
    zonesPerFleet: 10,
    sizes: [2, 2, 3, 3, 4, 4],
    ships: { coastal: 'galley', deep: 'caravel' },
    morale: 1.5,
    months: 6,
    sinkEveryDays: 7,
    shipsPerSinking: 2,
  },
  landings: {
    soldiersPerCargo: 1000,
    daysPerZone: 7,
    sinkPerShip: 1,
    penaltyPercent: 50,
    supportedPenaltyPercent: 20,
    supportDominance: 75,
  },
  dominance: { gainPoints: 5, lossPoints: 2, hostileLossPoints: 5 },
  battle: {
    damagePercent: 3,
    sunkWithinDays: 2,
    sunkBelowPercent: 10,
    moraleDrain: 1,
    admiralCapturedPercent: 50,
  },
}

const json = (value: unknown) => JSON.stringify(value, null, 2)

/** The test pack. An override replaces a file's text; `null` leaves the file out. */
/** The test pack's ai.json: south uses `southern`; the generic profiles. */
export const TEST_AI = {
  world: { logEntries: 500 },
  armyEveryDays: 5,
  retreatWithin: 2,
  gather: { percent: 25, within: 3 },
  attackRatio: 1.2,
  reserveMonths: 6,
  minStability: 30,
  warManpowerPercent: 50,
  reachShare: 0.75,
  busyRatio: 0.75,
  idleGold: { months: 24, drawdownMonths: 60 },
  swapSharePercent: 10,
  savings: {
    limits: { army: 300, navy: 300, building: 400, trade: 250 },
    warPercent: 50,
    threatRatio: 0.5,
    threatPercent: 33,
    luxuriesBelowPercent: 75,
    unhappyPercent: 33,
  },
  peace: { demandAt: 50, whiteAt: -50, whiteStability: 20 },
  economy: {
    tax: { high: 'high', moderate: 'moderate', low: 'low', highFrom: 60, lowBelow: 30 },
    foodShortDays: 30,
    foodShortWeight: 3,
    fortressGoldPerMonth: 2,
    proposeToPlayerMonths: 12,
    growthYears: 20,
    equipmentShortWeight: 3,
    mineralsYears: 2,
    equipmentDrawdownMonths: 24,
    importBudgetPercent: 30,
    importBelowPercent: 33,
    routePaybackMonths: 60,
    swapPercent: 150,
    goodsSurplusYears: 3,
    goodsFloor: 1000,
    shipMonths: 24,
    shipsAtOnce: 2,
    luxuryBudgetPercent: 25,
    middlemanPercent: 125,
    middlemanChoices: 3,
  },
  navy: { readyPercent: 50, splitFrom: 6 },
  choices: {
    weights: { gold: 3, stability: 1, meter: 1, relations: 0.2, land: 10, safety: 15 },
    localStabilityShare: 0.25,
    bonusPerPercent: 0.5,
    treatyAsRelation: 10,
    taskChancePercent: 50,
  },
  countries: { south: 'southern' } as Record<string, string>,
  profiles: ['southern', 'defensive', 'rebel_state'].map((id) => ({
    id,
    friends: [] as string[],
    rivals: id === 'southern' ? ['north'] : ([] as string[]),
    attacks: id === 'southern' ? ('rivalsAndNeighbours' as const) : ('never' as const),
    ratio: 1.3,
    withoutClaim: false,
    priorities: { army: 40, navy: 10, building: 30, trade: 20 },
    armySharePercent: 40,
    warArmySharePercent: 60,
    actionsPerMonth: 3,
    prefers: 'provinces' as const,
    tradeMinded: false,
    research: ['production'] as string[],
    advisors: ['treasury'] as string[],
    embargoRivals: id === 'southern',
    navySharePercent: 10,
    guardsColonialLanes: false,
  })),
}

export function testPack(
  overrides: Readonly<Record<string, string | Uint8Array | null>> = {},
): PackFiles {
  const files: Record<string, string | Uint8Array> = {
    'pack.json': json({ id: 'base', name: 'Test', version: '1' }),
    'common/calendar.json': json(TEST_CALENDAR),
    'common/speeds.json': json({ daysPerSecond: [0.5, 1, 2, 5, 10] }),
    'common/difficulty.json': json(TEST_DIFFICULTY),
    'common/countries.json': json(TEST_COUNTRIES),
    'common/factions.json': json(TEST_FACTIONS),
    'common/ai.json': json(TEST_AI),
    'map/provinces.json': json(TEST_PROVINCES),
    'map/provinces.png': testImage(),
    'map/regions.json': json(TEST_REGIONS),
    'common/terrain.json': json(TEST_TERRAIN),
    'common/economy.json': json(TEST_ECONOMY),
    'common/buildings.json': json(TEST_BUILDINGS),
    'common/government.json': json(TEST_GOVERNMENT),
    'common/advisors.json': json(TEST_ADVISORS),
    'common/events.json': json(TEST_EVENTS_CONFIG),
    'common/events/test.json': json(TEST_EVENTS),
    'common/decisions.json': json(TEST_DECISIONS),
    'common/tasks.json': json({ tasks: [] }),
    'common/traits.json': json(TEST_TRAITS),
    'common/dynasty.json': json(TEST_DYNASTY),
    'scenarios/149/dynasties.json': json(TEST_DYNASTIES),
    'common/diplomacy.json': json(TEST_DIPLOMACY),
    'scenarios/149/relations.json': json(TEST_RELATIONS),
    'common/trade.json': json(TEST_TRADE),
    'common/luxuries.json': json(TEST_LUXURIES),
    'common/units.json': json(TEST_UNITS),
    'common/rosters.json': json(TEST_ROSTERS),
    'common/military.json': json(TEST_MILITARY),
    'common/ships.json': json(TEST_SHIPS),
    'common/navy.json': json(TEST_NAVY),
    'common/research.json': json(TEST_RESEARCH),
    'scenarios/149/research.json': json(TEST_RESEARCH_START),
    'common/heritage.json': json(TEST_HERITAGE),
    'scenarios/149/armies.json': json(TEST_ARMIES),
    'scenarios/149/fleets.json': json(TEST_FLEETS),
    'scenarios/149/claims.json': json(TEST_CLAIMS),
    'scenarios/149/scenario.json': json(TEST_SCENARIO),
    'wiki/topics.json': json({ start: 'intro', topics: [{ id: 'basics' }] }),
    'wiki/en/intro.md': ARTICLE,
    'localization/en/test.yaml': ENGLISH,
  }
  for (const [path, text] of Object.entries(overrides)) {
    if (text === null) delete files[path]
    else files[path] = text
  }
  return files
}

/** The test pack with one JSON file changed by `edit`, which receives a copy of the file's value. */
export function testPackWith<T>(path: string, value: T, edit: (copy: T) => void): PackFiles {
  const copy = structuredClone(value)
  edit(copy)
  return testPack({ [path]: json(copy) })
}
