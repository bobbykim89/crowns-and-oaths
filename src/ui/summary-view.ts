import { formatGameDate, type Text } from '../data/localization'
import {
  daysInYear,
  fromDayNumber,
  goalAchieved,
  goldEarnedSoFar,
  goldIncome,
  goalOf,
  toNumber,
  worldRank,
  type Fixed,
  type GameRules,
  type GameState,
} from '../sim'
import { countryName } from './country-name'
import { personName } from './family-view'
import { UI_TEXT } from './text-keys'

/** One line of the summary: what it counts, and how many. */
export interface SummaryRow {
  label: string
  value: string
}

/** The end-of-campaign summary of one country. */
export interface SummaryView {
  title: string
  fallen: boolean
  header: { country: string; ruler: string | null; date: string; difficulty: string }
  /** Its faction's goal and whether it was achieved; null when its faction has none. */
  goal: { line: string; achieved: boolean } | null
  /** On the start day against today. */
  thenAndNow: SummaryRow[]
  /** Realm, War, Sea and Fate. */
  groups: { title: string; rows: SummaryRow[] }[]
}

/** `country`'s campaign as `game` ends it: its record, its goal, and then against now. */
export function summaryView(
  game: GameState,
  rules: GameRules,
  text: Text,
  country: string,
): SummaryView {
  const { t } = text
  const record = game.records[country]!
  const here = game.countries[country]
  const ruler = here?.dynasty?.ruler ?? null
  const whole = (n: number) => text.number(n, { decimals: 0 })
  const amount = (n: Fixed) => whole(Math.floor(toNumber(n)))
  const year = (day: number) => String(fromDayNumber(rules.calendar, day).year)
  const row = (label: string, value: string): SummaryRow => ({ label: t(label), value })
  const yearDays = daysInYear(rules.calendar)

  const owned = Object.values(game.provinces).filter((p) => p.owner === country)
  const population = owned.reduce((sum, p) => sum + p.population, 0)
  const income = here?.lastMonth ? goldIncome(here.lastMonth) : 0
  const rank = worldRank(game, rules, country)
  const change = (then: string, now: string) => t(UI_TEXT.summaryChange, { then, now })

  // The longest reign, the one still going included.
  const current = ruler === null ? null : { ...ruler, days: game.day - record.reignStart }
  const longest =
    current !== null && current.days > (record.longestReign?.days ?? -1)
      ? current
      : record.longestReign
  const reign =
    longest === null
      ? t(UI_TEXT.summaryNone)
      : t(UI_TEXT.summaryReign, {
          name: personName(game, text, rules, country, {
            given: longest.given,
            regnal: longest.regnal,
            sex: longest.sex,
            role: 'ruler',
          }),
          years: whole(Math.floor(longest.days / yearDays)),
        })

  const faction = rules.factions.of[country]
  const story: SummaryRow[] = []
  if (faction !== undefined && rules.factions.colonization?.factions.includes(faction)) {
    story.push(row(UI_TEXT.summaryColonies, whole(record.coloniesFounded)))
  }
  if (record.greatRevolts.faced > 0) {
    story.push(row(UI_TEXT.summaryRevoltsFaced, whole(record.greatRevolts.faced)))
    story.push(row(UI_TEXT.summaryRevoltsSurvived, whole(record.greatRevolts.survived)))
  }
  const goal = goalOf(rules, country)
  for (const c of goal?.conditions ?? []) {
    if (c.kind !== 'tookDecision') continue
    const taken = Object.hasOwn(here?.decisions ?? {}, c.decision)
    story.push({
      label: t(`decision.${c.decision}.name`),
      value: t(taken ? UI_TEXT.summaryTaken : UI_TEXT.summaryNotTaken),
    })
  }

  return {
    title: t(game.campaign.fallen ? UI_TEXT.summaryFallen : UI_TEXT.summaryEnded),
    fallen: game.campaign.fallen,
    header: {
      country: countryName(game, text, country),
      ruler:
        ruler === null ? null : personName(game, text, rules, country, { ...ruler, role: 'ruler' }),
      date: formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, game.day)),
      difficulty: t(`difficulty.${game.difficulty}.name`),
    },
    goal:
      goal === null || faction === undefined
        ? null
        : {
            line: t(`faction.${faction}.goal`),
            // A fallen realm has failed its goal, whatever it met before it fell.
            achieved: !game.campaign.fallen && goalAchieved(game, rules, country) === true,
          },
    thenAndNow: [
      row(UI_TEXT.summaryProvinces, change(whole(record.start.provinces), whole(owned.length))),
      row(UI_TEXT.summaryPopulation, change(whole(record.start.population), whole(population))),
      row(
        UI_TEXT.summaryIncome,
        change(
          record.start.income === null ? t(UI_TEXT.summaryNone) : amount(record.start.income),
          amount(income),
        ),
      ),
      // A fallen country is last of all.
      row(
        UI_TEXT.summaryRank,
        t(UI_TEXT.summaryRankOf, {
          rank: whole(rank.rank),
          of: whole(Math.max(rank.rank, rank.of)),
        }),
      ),
    ],
    groups: [
      {
        title: t(UI_TEXT.summaryRealm),
        rows: [
          row(UI_TEXT.summaryRulers, whole(record.rulers)),
          row(UI_TEXT.summaryLongestReign, reign),
          row(UI_TEXT.summaryGained, whole(record.provinces.gained)),
          row(UI_TEXT.summaryLost, whole(record.provinces.lost)),
          row(
            UI_TEXT.summaryMost,
            t(UI_TEXT.summaryInYear, {
              count: whole(record.provinces.most),
              year: year(record.provinces.mostDay),
            }),
          ),
          row(UI_TEXT.summaryGold, amount(goldEarnedSoFar(game, country))),
          row(UI_TEXT.summaryYearsAtWar, text.number(record.daysAtWar / yearDays, { decimals: 1 })),
        ],
      },
      {
        title: t(UI_TEXT.summaryWar),
        rows: [
          row(UI_TEXT.summaryWarsFought, whole(record.wars.fought)),
          row(UI_TEXT.summaryWarsWon, whole(record.wars.won)),
          row(UI_TEXT.summaryWarsLost, whole(record.wars.lost)),
          row(UI_TEXT.summaryWarsDrawn, whole(record.wars.drawn)),
          row(UI_TEXT.summaryBattlesWon, whole(record.battles.won)),
          row(UI_TEXT.summaryBattlesLost, whole(record.battles.lost)),
          row(
            UI_TEXT.summaryLargestBattle,
            t(UI_TEXT.summaryEnemySoldiers, { count: amount(record.battles.largestWon) }),
          ),
          row(UI_TEXT.summaryLostInBattle, amount(record.soldiers.lostInBattle)),
          row(UI_TEXT.summaryKilled, amount(record.soldiers.killed)),
          row(UI_TEXT.summaryLostOutside, amount(record.soldiers.lostOutside)),
          row(
            UI_TEXT.summaryLargestArmy,
            t(UI_TEXT.summaryRegimentsInYear, {
              count: whole(record.largestArmy.regiments),
              year: year(record.largestArmy.day),
            }),
          ),
        ],
      },
      {
        title: t(UI_TEXT.summarySea),
        rows: [
          row(UI_TEXT.summaryShipsLost, whole(record.ships.lost)),
          row(UI_TEXT.summaryShipsSunk, whole(record.ships.sunk)),
          row(UI_TEXT.summaryCargoLost, whole(record.ships.cargoLost)),
          row(UI_TEXT.summaryPiracyStopped, whole(record.piracyStopped)),
          row(UI_TEXT.summaryTakenByPirates, whole(record.takenByPirates)),
          row(UI_TEXT.summaryPlundered, amount(record.plunderedByRaiders)),
        ],
      },
      {
        title: t(UI_TEXT.summaryFate),
        rows: [row(UI_TEXT.summaryPlague, whole(record.plague)), ...story],
      },
    ],
  }
}
