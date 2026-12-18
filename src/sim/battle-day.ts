import { findPath, retreatTarget } from './army-paths'
import { recordBattleEnd, recordFight, type FightSide } from './records'
import { recordWarBattle } from './war-support'
import {
  hostile,
  lossRatio,
  moraleExtra,
  moraleLoss,
  otherSide,
  sideArmies,
  sidePower,
  takeLosses,
} from './battles'
import { withoutCommander } from './commanders'
import { nextFloat, rollDie } from './dice'
import { mul, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import {
  armySoldiers,
  maxMorale,
  REBELS,
  type Army,
  type Battle,
  type BattleDay,
  type BattleSide,
  type BattleSideId,
} from './military'
import { endRevolt } from './rebels'
import { notify } from './succession'
import { sideIn, warById, warsBetween, withWar } from './war'

// The day's battles: yesterday's arrivals join their side; armies that meet a hostile army start a battle
// or join one; every battle fights a day with the game's dice; a side whose morale or soldiers run out is
// beaten, and retreats or is annihilated.

const SIDES: readonly BattleSideId[] = ['attacker', 'defender']

/** "battle-12" → 12, so battles go in the order they started. */
const idNumber = (id: string) => Number(id.replace(/\D/g, '')) || 0
const byId = <T extends { id: string }>(list: readonly T[]) =>
  [...list].sort((a, b) => idNumber(a.id) - idNumber(b.id))

const soldiersOf = (armies: readonly Army[]) => armies.reduce((s, a) => s + armySoldiers(a), 0)

function withArmy(state: GameState, army: Army): GameState {
  return {
    ...state,
    military: { ...state.military, armies: { ...state.military.armies, [army.id]: army } },
  }
}

function withBattle(state: GameState, battle: Battle | null, id: string): GameState {
  const battles = { ...state.military.battles }
  if (battle) battles[id] = battle
  else delete battles[id]
  return { ...state, military: { ...state.military, battles } }
}

/**
 * Each battle without the armies that are gone, and with yesterday's arrivals moved into their sides (each
 * adding its soldiers to its side's start). A battle left with an empty side ends with no result.
 */
function joinDay(state: GameState): GameState {
  let s = state
  for (const battle of byId(Object.values(state.military.battles))) {
    const exists = (id: string) => s.military.armies[id] !== undefined
    const sides: Record<BattleSideId, BattleSide> = {
      attacker: { ...battle.attacker, armies: battle.attacker.armies.filter(exists) },
      defender: { ...battle.defender, armies: battle.defender.armies.filter(exists) },
    }
    for (const j of battle.joining) {
      const army = s.military.armies[j.army]
      if (!army) continue
      const side = sides[j.side]
      sides[j.side] = {
        ...side,
        armies: [...side.armies, army.id],
        start: side.start + armySoldiers(army),
        brought: {
          ...side.brought,
          [army.country]: (side.brought[army.country] ?? 0) + armySoldiers(army),
        },
      }
    }
    const over = sides.attacker.armies.length === 0 || sides.defender.armies.length === 0
    s = withBattle(s, over ? null : { ...battle, ...sides, joining: [] }, battle.id)
  }
  return s
}

/**
 * Whether `army` can fight beside `side` against `enemies`: hostile to every army of `enemies` (at least
 * one) and to none of `side`. With several wars at once, an army hostile to one side may be hostile to
 * someone on the other too; it fights on neither.
 */
const fitsBeside = (
  state: GameState,
  side: readonly Army[],
  enemies: readonly Army[],
  army: Army,
): boolean =>
  enemies.length > 0 &&
  enemies.every((a) => hostile(state, a.country, army.country)) &&
  !side.some((a) => hostile(state, a.country, army.country))

/**
 * Armies meeting a hostile army: one in a battle's province that fits beside one side (hostile to every army
 * of the other and to none of its own) goes on the list to join it tomorrow; mutually hostile armies in a
 * province without a battle start one, the side
 * whose armies all arrived today attacking (the rebels' side when both did). Every army that joins or
 * starts a battle stops. An army that does either on its landing day carries its landing penalty into the
 * battle.
 */
function meetDay(
  state: GameState,
  arrived: ReadonlySet<string>,
  provinces: ReadonlySet<string> | null = null,
): GameState {
  let s = state
  const busy = new Set<string>()
  for (const b of Object.values(s.military.battles)) {
    for (const id of [...b.attacker.armies, ...b.defender.armies]) busy.add(id)
    for (const j of b.joining) busy.add(j.army)
  }
  const free = byId(Object.values(s.military.armies)).filter(
    (a) => !busy.has(a.id) && !a.retreating && (provinces === null || provinces.has(a.province)),
  )
  const stop = (army: Army) =>
    (s = withArmy(s, { ...s.military.armies[army.id]!, path: [], progress: 0 }))
  const byProvince = new Map<string, Army[]>()
  for (const army of free) {
    byProvince.set(army.province, [...(byProvince.get(army.province) ?? []), army])
  }
  for (const [province, armies] of byProvince) {
    const battle = Object.values(s.military.battles).find((b) => b.province === province)
    if (battle) {
      const attackers = sideArmies(s, battle, 'attacker')
      const defenders = sideArmies(s, battle, 'defender')
      const joining = [...battle.joining]
      let landing = battle.landing
      for (const army of armies) {
        const toAttackers = fitsBeside(s, attackers, defenders, army)
        const toDefenders = fitsBeside(s, defenders, attackers, army)
        if (toAttackers === toDefenders) continue
        joining.push({ army: army.id, side: toDefenders ? 'defender' : 'attacker' })
        if (army.landed?.day === s.day) landing = { ...landing, [army.id]: army.landed.penalty }
        stop(army)
      }
      s = withBattle(s, { ...battle, joining, ...(landing ? { landing } : {}) }, battle.id)
      continue
    }
    // The sides form around the first army with an enemy here: its enemies that are not at war with one
    // another, then those who fight all of them beside it. Anyone else stays out, and may join tomorrow.
    const first = armies.find((a) => armies.some((b) => hostile(s, a.country, b.country)))
    if (!first) continue
    const ours = [first]
    const theirs: Army[] = []
    for (const a of armies) if (fitsBeside(s, theirs, ours, a)) theirs.push(a)
    for (const a of armies) {
      if (!ours.includes(a) && fitsBeside(s, ours, theirs, a)) ours.push(a)
    }
    const allArrived = (side: readonly Army[]) => side.every((a) => arrived.has(a.id))
    let attackers: Army[]
    if (allArrived(ours) !== allArrived(theirs)) attackers = allArrived(ours) ? ours : theirs
    else attackers = theirs.some((a) => a.country === REBELS) ? theirs : ours
    const defenders = attackers === ours ? theirs : ours
    const id = `battle-${s.military.nextId}`
    s = { ...s, military: { ...s.military, nextId: s.military.nextId + 1 } }
    for (const army of [...attackers, ...defenders]) stop(army)
    const landed = [...attackers, ...defenders].filter((a) => a.landed?.day === s.day)
    const landing = Object.fromEntries(landed.map((a) => [a.id, a.landed!.penalty]))
    s = withBattle(
      s,
      {
        id,
        province,
        day: 0,
        attacker: newSide(attackers),
        defender: newSide(defenders),
        joining: [],
        last: null,
        ...(landed.length > 0 ? { landing } : {}),
      },
      id,
    )
  }
  return s
}

/** The side's armies with `total` morale shared out by each army's maximum, none past its own. */
function shareMorale(rules: GameRules, armies: readonly Army[], total: Fixed): Army[] {
  const maxes = armies.map((a) => maxMorale(rules, a))
  const all = maxes.reduce((sum, m) => sum + m, 0)
  return armies.map((army, i) => ({
    ...army,
    morale: all === 0 ? 0 : Math.min(maxes[i]!, mul(total, ratio(maxes[i]!, all))),
  }))
}

/** One day of `battle`: the dice, both powers, the losses and the morale; then, if a side broke, the end. */
function fightDay(state: GameState, rules: GameRules, start: Battle): GameState {
  const battle: Battle = { ...start, day: start.day + 1 }
  let dice = state.dice
  const rolls = {} as Record<BattleSideId, number>
  for (const side of SIDES) {
    const [roll, next] = rollDie(dice, 6)
    rolls[side] = roll
    dice = next
  }
  let s: GameState = { ...state, dice }
  const power = {
    attacker: sidePower(s, rules, battle, 'attacker', rolls.attacker),
    defender: sidePower(s, rules, battle, 'defender', rolls.defender),
  }
  const r = lossRatio(rules, power.attacker.total, power.defender.total)
  const loss = rules.military.battle.loss
  const rates = { attacker: ratio(loss, r), defender: mul(loss, r) }
  const moraleLost = {
    attacker: moraleLoss(s, rules, battle, 'attacker', power.attacker.total, power.defender.total),
    defender: moraleLoss(s, rules, battle, 'defender', power.defender.total, power.attacker.total),
  }
  const extra = {
    attacker: moraleExtra(s, rules, battle, 'attacker'),
    defender: moraleExtra(s, rules, battle, 'defender'),
  }
  const days = {} as Record<BattleSideId, BattleDay>
  const sides = { attacker: battle.attacker, defender: battle.defender }
  const fight = { attacker: fightSide(battle.attacker), defender: fightSide(battle.defender) }
  for (const side of SIDES) {
    const armies = sideArmies(s, battle, side)
    const morale = armies.reduce((sum, a) => sum + a.morale, 0)
    const hit = takeLosses(rules, armies, rates[side])
    armies.forEach((army, i) => {
      const after = hit.armies[i]
      add(fight[side].lost, army.country, armySoldiers(army) - (after ? armySoldiers(after) : 0))
    })
    const shared = shareMorale(rules, hit.armies, Math.max(0, morale - moraleLost[side]))
    for (const army of shared) s = withArmy(s, army)
    days[side] = {
      roll: rolls[side],
      power: power[side],
      lost: hit.lost,
      moraleLost: moraleLost[side],
      moraleExtra: extra[side],
    }
    sides[side] = { ...sides[side], lost: sides[side].lost + hit.lost }
  }
  s = recordFight(s, 'land', [fight.attacker, fight.defender])
  const fought: Battle = { ...battle, ...sides, last: days }
  s = withBattle(s, fought, fought.id)
  const broken = (side: BattleSideId) => {
    const armies = sideArmies(s, fought, side)
    return armies.reduce((sum, a) => sum + a.morale, 0) === 0 || soldiersOf(armies) === 0
  }
  if (broken('attacker')) return endBattle(s, rules, fought, 'attacker')
  if (broken('defender')) return endBattle(s, rules, fought, 'defender')
  return s
}

/**
 * The end of `battle`, `loser` beaten: annihilated if beaten within the first days, under the share of its
 * starting soldiers, or rebels; otherwise each army retreats at 0 morale to its nearest safe province, or
 * is annihilated with nowhere to go. An annihilated army's commander is killed, and its soldiers count among
 * its side's losses. Beaten rebels end their
 * revolt. The player hears the result of a battle their armies fought.
 */
function endBattle(
  state: GameState,
  rules: GameRules,
  battle: Battle,
  loser: BattleSideId,
): GameState {
  const { annihilate } = rules.military.battle
  const winner = otherSide(loser)
  const losers = sideArmies(state, battle, loser)
  const winners = sideArmies(state, battle, winner)
  const rebels = losers.some((a) => a.country === REBELS)
  const wholeSide =
    battle.day <= annihilate.withinDays ||
    (battle[loser].start > 0 &&
      ratio(soldiersOf(losers), battle[loser].start) < annihilate.below) ||
    rebels
  let s = withBattle(state, null, battle.id)
  // The wars it was fought in: each where a loser's country and a winner's fight on opposite sides. Rebels
  // never make one.
  const winning = winners.map((w) => w.country)
  const wars = warsBetween(
    s,
    losers.map((a) => a.country),
    winning,
  )
  const fallen = new Set<string>()
  let annihilated = 0
  let gone = 0
  for (const army of losers) {
    const target = wholeSide ? null : retreatTarget(s, rules, army, battle.province)
    const path = target === null ? null : findPath(s, rules, army, target)
    if (path && path.path.length > 0) {
      s = withArmy(s, { ...army, morale: 0, retreating: true, path: path.path, progress: 0 })
      continue
    }
    annihilated++
    fallen.add(army.id)
    gone += soldiersOf([army])
    if (army.commander !== null) {
      const commander = (s.military.commanders[army.country] ?? []).find(
        (c) => c.id === army.commander,
      )
      s = withoutCommander(s, army.country, army.commander)
      let how: 'killed' | 'captured' = 'killed'
      // His country's own war with the winners: in a battle shared across wars, not the first pair's.
      const own = warsBetween(s, [army.country], winning)[0] ?? null
      if (own && commander) {
        // Captured or killed on the game's dice, in army order.
        const [roll, dice] = nextFloat(s.dice)
        s = { ...s, dice }
        const current = own ? warById(s, own.id) : null
        if (current && Math.floor(roll * ONE) < rules.military.war.capture) {
          how = 'captured'
          const captive = { ...commander, country: army.country }
          s = withWar(s, { ...current, captives: [...current.captives, captive] })
        }
      }
      if (commander && army.country === s.player) {
        s = notify(s, { notice: 'commanderGone', country: army.country, commander, how })
      }
    }
    const armies = { ...s.military.armies }
    delete armies[army.id]
    s = { ...s, military: { ...s.military, armies } }
  }
  // The annihilated armies' soldiers are lost in battle too, killed by the winners by the men each brought.
  const strength = new Map(Object.entries(battle[winner].brought))
  const wiped = new Map<string, number>()
  for (const army of losers) if (fallen.has(army.id)) add(wiped, army.country, armySoldiers(army))
  s = recordFight(s, 'land', [
    { strength, lost: new Map() },
    { strength: new Map(), lost: wiped },
  ])
  s = recordBattleEnd(
    s,
    winners.map((a) => a.country),
    losers.map((a) => a.country),
    battle[loser].start,
  )
  // Support counts the battle once for each country that fought it in a war.
  if (wars.length > 0) {
    const inWar = (c: string) => wars.some((w) => sideIn(w, c) !== null)
    s = recordWarBattle(s, winning.filter(inWar), losers.map((a) => a.country).filter(inWar))
  }
  if (rebels) s = endRevolt(s, rules, battle.province)
  // Each war counts the battle once: annihilated if every losing army of its own was.
  const { battlePoints } = rules.military.war
  for (const war of wars) {
    const current = warById(s, war.id)
    const won = winning.find((c) => sideIn(war, c) !== null)
    if (!current || won === undefined) continue
    const beaten = losers.filter((a) => sideIn(war, a.country) !== null)
    const points = beaten.every((a) => fallen.has(a.id))
      ? battlePoints.annihilated
      : battlePoints.won
    const battles = current.battles + (sideIn(war, won) === 'attackers' ? points : -points)
    s = withWar(s, { ...current, battles })
  }
  const player = s.player
  const ours = (armies: readonly Army[]) => armies.some((a) => a.country === player)
  if (player !== null && (ours(losers) || ours(winners))) {
    const won = ours(winners)
    const mine = won ? winner : loser
    const theirs = otherSide(mine)
    // An annihilated army's survivors are lost too, on top of the battle's daily losses.
    const reported = (side: BattleSideId) => battle[side].lost + (side === loser ? gone : 0)
    const enemy = (won ? losers : winners)[0]?.country ?? REBELS
    s = notify(s, {
      notice: 'battle',
      country: player,
      province: battle.province,
      won,
      enemy,
      lost: reported(mine),
      enemyLost: reported(theirs),
      loserFate: annihilated === losers.length ? 'annihilated' : 'retreated',
    })
  }
  return s
}

/**
 * A day of battles: yesterday's arrivals join; armies meeting a hostile army start a battle or join one;
 * each battle fights a day; beaten sides retreat or are annihilated. `arrived` holds the armies that
 * entered their province or formed today.
 */
export function battleDay(
  state: GameState,
  rules: GameRules,
  arrived: ReadonlySet<string>,
): GameState {
  let s = meetDay(joinDay(state), arrived)
  for (const battle of byId(Object.values(s.military.battles))) {
    const current = s.military.battles[battle.id]
    if (current) s = fightDay(s, rules, current)
  }
  return s
}

/**
 * After the day's training: armies formed today (`formed`) in a battle's province go on its joining list,
 * to fight from tomorrow, and in a province with a hostile army they meet it now, as an army that marched in
 * would have.
 */
export function meetFormed(state: GameState, formed: ReadonlySet<string>): GameState {
  if (formed.size === 0) return state
  const provinces = new Set([...formed].flatMap((id) => state.military.armies[id]?.province ?? []))
  return meetDay(state, formed, provinces)
}

/** A side of a day's fighting, its kills split by the men each country brought; no losses counted yet. */
const fightSide = (side: BattleSide): FightSide & { lost: Map<string, number> } => ({
  strength: new Map(Object.entries(side.brought)),
  lost: new Map(),
})

/** A new battle's side of `armies`: their soldiers, and the men each country brought. */
function newSide(armies: readonly Army[]): BattleSide {
  const brought = new Map<string, number>()
  for (const army of armies) add(brought, army.country, armySoldiers(army))
  return {
    armies: armies.map((a) => a.id),
    start: soldiersOf(armies),
    lost: 0,
    brought: Object.fromEntries(brought),
  }
}

/** `amount` added to `country`'s entry. */
function add(m: Map<string, number>, country: string, amount: number): void {
  m.set(country, (m.get(country) ?? 0) + amount)
}
