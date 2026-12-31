import { rulerEffects } from './dynasty'
import { coalShort } from './coal'
import { equipmentStrength, regimentEquipmentUpkeep } from './equipment'
import { mul, mulWide, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import {
  foodShort,
  maxMorale,
  REBELS,
  unitOf,
  type Army,
  type Battle,
  type BattleSideId,
  type PowerBreakdown,
  type Regiment,
} from './military'
import { controllerOf } from './ownership'
import { heritageBonus, terrainStat, unitTagStat } from './heritage-rules'
import { factionBonus } from './meters'
import { fortressIn, researchBonus } from './research'
import { atWar, onSameSide } from './war'

// Battles as pure rules: who fights whom, a side's power with what made it, the day's losses and the
// morale each side loses. The daily step that starts, fights and ends battles is in battle-day.ts.

/** Whether two armies' countries fight on sight: in 9b, exactly one of them is the rebels (9c adds war). */
export function hostile(state: GameState, a: string, b: string): boolean {
  return (a === REBELS) !== (b === REBELS) || atWar(state, a, b)
}

export function otherSide(side: BattleSideId): BattleSideId {
  return side === 'attacker' ? 'defender' : 'attacker'
}

/** The battle `army` fights in or is joining, or null. */
export function battleOf(state: GameState, army: string): Battle | null {
  for (const battle of Object.values(state.military.battles)) {
    if (
      battle.attacker.armies.includes(army) ||
      battle.defender.armies.includes(army) ||
      battle.joining.some((j) => j.army === army)
    ) {
      return battle
    }
  }
  return null
}

/** A side's armies that still exist. */
export function sideArmies(state: GameState, battle: Battle, side: BattleSideId): Army[] {
  return battle[side].armies.flatMap((id) => state.military.armies[id] ?? [])
}

/** A side's morale and maximum: the sums of its armies'. */
export function sideMorale(
  state: GameState,
  rules: GameRules,
  battle: Battle,
  side: BattleSideId,
): { morale: Fixed; max: Fixed } {
  let morale = 0
  let max = 0
  for (const army of sideArmies(state, battle, side)) {
    morale += army.morale
    max += maxMorale(rules, army)
  }
  return { morale, max }
}

/** The regiments of a side's armies that still have soldiers. */
function standing(armies: readonly Army[]): Regiment[] {
  return armies.flatMap((a) => a.regiments.filter((r) => r.soldiers > 0))
}

/** The share of `regiments` that carry any of `tags` (a regiment counts once). */
function tagShare(
  rules: GameRules,
  regiments: readonly Regiment[],
  tags: readonly string[],
): Fixed {
  if (tags.length === 0 || regiments.length === 0) return 0
  const count = regiments.filter((r) =>
    unitOf(rules, r.unit).tags.some((t) => tags.includes(t)),
  ).length
  return ratio(count, regiments.length)
}

/** The side's best commander's points in the stat it fights with; 0 with none. */
function bestCommander(
  state: GameState,
  armies: readonly Army[],
  stat: 'offense' | 'defense',
): number {
  let best = 0
  for (const army of armies) {
    if (army.commander === null) continue
    const found = (state.military.commanders[army.country] ?? []).find(
      (c) => c.id === army.commander,
    )
    if (found) best = Math.max(best, found[stat])
  }
  return best
}

/**
 * The defense a fortress in `province` gives the armies defending it: the best fortress there, with its
 * controller's Fortification, when its controller fights on their side (the same country or the same war side); 0 otherwise.
 */
function fortressDefense(
  state: GameState,
  rules: GameRules,
  province: string,
  armies: readonly Army[],
): Fixed {
  const holder = controllerOf(state, province)
  if (holder === null) return 0
  const ours = armies.some((a) => onSameSide(state, a.country, holder))
  if (!ours) return 0
  return fortressIn(state, rules, province)?.defense ?? 0
}

/** What a battle adds around an army: none of it applies outside one (see `armyPower`). */
interface Ground {
  /** The battle province's terrain and features; empty outside a battle. */
  places: readonly string[]
  /** The battle province's main terrain, for heritage on the ground; null outside a battle. */
  terrain: string | null
  /** The enemy's standing regiments, for matchups. */
  enemy: readonly Regiment[]
  /** The side's morale penalty (≤ 0). */
  penalty: Fixed
  /** The army's landing penalty (≤ 0). */
  landed: Fixed
  /** A defended fortress's defense. */
  fortress: Fixed
}

const NO_GROUND: Ground = {
  places: [],
  terrain: null,
  enemy: [],
  penalty: 0,
  landed: 0,
  fortress: 0,
}

/** One army's sums: each modifier weighted by the strength it applies to, and its total before the commander. */
interface ArmySums {
  units: Fixed
  terrain: Fixed
  matchups: Fixed
  heritage: Fixed
  morale: Fixed
  landing: Fixed
  inner: Fixed
  archers: Fixed
  trait: Fixed
  research: Fixed
  faction: Fixed
  food: Fixed
  coalHalved: boolean
  /** The units' strength an equipment shortage took from its paying regiments (≥ 0). */
  equipmentLost: Fixed
  total: Fixed
}

/**
 * `army`'s sums for `stat`: each regiment's stat × soldiers ÷ regiment size × (1 + terrain + matchups +
 * heritage + morale penalty + landing, never below 0), a Battle Engine's attack halved in a coal shortage; the
 * army's sum × (1 + archers on attack + its ruler's trait + its country's research + faction + a defended
 * fortress) × (1 − food shortage).
 */
function armySums(
  state: GameState,
  rules: GameRules,
  army: Army,
  stat: 'attack' | 'defense',
  ground: Ground,
): ArmySums {
  const { battle: b, regimentSize } = rules.military
  const attacking = stat === 'attack'
  let units = 0
  let terrainSum = 0
  let matchupSum = 0
  let heritageSum = 0
  let moraleSum = 0
  let landingSum = 0
  let inner = 0
  let archers = 0
  let coalHalved = false
  let equipmentLost = 0
  // A burner short of coal: its weak units (Battle Engines) attack at half.
  const coalOut = attacking && army.country !== REBELS && coalShort(state, rules, army.country)
  // Short of equipment upkeep: the regiments that pay it fight weaker, on attack and defense alike.
  const equipped = army.country === REBELS ? ONE : equipmentStrength(state, rules, army.country)
  // The army's heritage: its terrain penalties cut, its tags' and the ground's bonuses.
  const owner = army.country === REBELS ? null : army.country
  const penaltyFactor = ONE + heritageBonus(rules, owner, 'army.terrainPenalty')
  const groundBonus =
    ground.terrain === null ? 0 : heritageBonus(rules, owner, terrainStat(stat, ground.terrain))
  for (const r of army.regiments) {
    const unit = unitOf(rules, r.unit)
    archers += unit.auxiliary.attack
    if (r.soldiers <= 0) continue
    const halved = coalOut && rules.factions.coal.weakUnits.includes(unit.id)
    if (halved) coalHalved = true
    const full = mul(unit[stat], ratio(r.soldiers, regimentSize))
    const fueled = halved ? Math.floor(full / 2) : full
    const strength =
      equipped < ONE && regimentEquipmentUpkeep(rules, r) > 0 ? mul(fueled, equipped) : fueled
    equipmentLost += fueled - strength
    let terrain = 0
    for (const place of ground.places) {
      const effect = unit.terrain[place]?.[stat] ?? 0
      terrain += effect < 0 ? mul(effect, penaltyFactor) : effect
    }
    let heritage = groundBonus
    for (const tag of unit.tags) heritage += heritageBonus(rules, owner, unitTagStat(tag, stat))
    const matchups =
      mul(b.matchup.strong, tagShare(rules, ground.enemy, unit.strongAgainst)) -
      mul(b.matchup.weak, tagShare(rules, ground.enemy, unit.weakAgainst))
    const landing = unit.landsFreely ? 0 : ground.landed
    units += strength
    terrainSum += mul(strength, terrain)
    matchupSum += mul(strength, matchups)
    heritageSum += mul(strength, heritage)
    moraleSum += mul(strength, ground.penalty)
    landingSum += mul(strength, landing)
    inner += mul(
      strength,
      Math.max(0, ONE + terrain + matchups + heritage + ground.penalty + landing),
    )
  }
  const archerBonus = attacking ? Math.min(archers, rules.military.auxiliaryCaps.attack) : 0
  const rebel = army.country === REBELS
  const trait = rebel ? 0 : rulerEffects(state, rules, army.country)[stat]
  const research = rebel ? 0 : researchBonus(state, rules, army.country, `army.${stat}`)
  const faction = rebel ? 0 : factionBonus(state, rules, army.country, `army.${stat}`)
  const steps = rebel ? 0 : Math.round(foodShort(state, army.country) / (ONE / 10))
  const food = -Math.min(ONE, steps * rules.military.shortage.perTenPercent)
  // An army's and a side's sums can be large: their products go through mulWide.
  return {
    units,
    terrain: terrainSum,
    matchups: matchupSum,
    heritage: heritageSum,
    morale: moraleSum,
    landing: landingSum,
    inner,
    archers: mulWide(inner, archerBonus),
    trait: mulWide(inner, trait),
    research: mulWide(inner, research),
    faction: mulWide(inner, faction),
    food: mulWide(inner, food),
    coalHalved,
    equipmentLost,
    total: mulWide(
      mulWide(inner, Math.max(0, ONE + archerBonus + trait + research + faction + ground.fortress)),
      ONE + food,
    ),
  }
}

const weighted = (sum: Fixed, of: Fixed) => (of === 0 ? 0 : ratio(sum, of))

/**
 * A side's power today with `roll`, and why: each army's sums (see `armySums`) on the battle's ground; the
 * side's sum × the commander bonus × the die.
 */
export function sidePower(
  state: GameState,
  rules: GameRules,
  battle: Battle,
  side: BattleSideId,
  roll: number,
): PowerBreakdown {
  const b = rules.military.battle
  const attacking = side === 'attacker'
  const stat = attacking ? 'attack' : 'defense'
  const armies = sideArmies(state, battle, side)
  const enemy = standing(sideArmies(state, battle, otherSide(side)))
  const { morale, max } = sideMorale(state, rules, battle, side)
  const penalty = max === 0 ? 0 : -mul(b.moralePenalty, ONE - Math.min(ONE, ratio(morale, max)))
  const here = rules.provinces.find((p) => p.key === battle.province)
  const places = here ? [here.terrain, ...here.features] : []
  const fortress = attacking ? 0 : fortressDefense(state, rules, battle.province, armies)
  const sums = armies.map((army) =>
    armySums(state, rules, army, stat, {
      places,
      terrain: here?.terrain ?? null,
      enemy,
      penalty,
      landed: battle.landing?.[army.id] ?? 0,
      fortress,
    }),
  )
  const sum = (key: Exclude<keyof ArmySums, 'coalHalved'>) =>
    sums.reduce((total, x) => total + x[key], 0)
  const units = sum('units')
  const inner = sum('inner')
  const commander =
    ONE + bestCommander(state, armies, attacking ? 'offense' : 'defense') * b.commanderPerPoint
  const dice = b.dice[roll - 1] ?? ONE
  return {
    units,
    terrain: weighted(sum('terrain'), units),
    matchups: weighted(sum('matchups'), units),
    heritage: weighted(sum('heritage'), units),
    morale: weighted(sum('morale'), units),
    landing: weighted(sum('landing'), units),
    archers: weighted(sum('archers'), inner),
    trait: weighted(sum('trait'), inner),
    research: weighted(sum('research'), inner),
    faction: weighted(sum('faction'), inner),
    food: weighted(sum('food'), inner),
    equipment: 0 - weighted(sum('equipmentLost'), units + sum('equipmentLost')),
    fortress,
    coalShort: sums.some((x) => x.coalHalved),
    commander,
    dice,
    total: mulWide(mulWide(sum('total'), commander), dice),
  }
}

/** An army's strength away from any battle, and why: what `sidePower` would give it alone, before the die. */
export interface ArmyPower {
  /** Σ stat × soldiers ÷ regiment size. */
  units: Fixed
  /** Its heritage on its regiments' tags, weighted like the battle's. */
  heritage: Fixed
  archers: Fixed
  trait: Fixed
  research: Fixed
  faction: Fixed
  /** Food shortage (≤ 0). */
  food: Fixed
  /** Whether a coal shortage halved a Battle Engine's attack. */
  coalShort: boolean
  /** The share of its units' strength an equipment shortage took (≤ 0). */
  equipment: Fixed
  /** Its own commander's bonus, a multiplier. */
  commander: Fixed
  total: Fixed
}

/**
 * `army`'s attack or defense wherever it fights: its regiments, heritage on their tags, archers on attack, its
 * ruler's trait, research, faction and food shortage, × its own commander. Terrain, matchups, morale, a landing,
 * a fortress and the die belong to a battle and are left out.
 */
export function armyPower(
  state: GameState,
  rules: GameRules,
  army: Army,
  stat: 'attack' | 'defense',
): ArmyPower {
  const s = armySums(state, rules, army, stat, NO_GROUND)
  const commander =
    ONE +
    bestCommander(state, [army], stat === 'attack' ? 'offense' : 'defense') *
      rules.military.battle.commanderPerPoint
  return {
    units: s.units,
    heritage: weighted(s.heritage, s.units),
    archers: weighted(s.archers, s.inner),
    trait: weighted(s.trait, s.inner),
    research: weighted(s.research, s.inner),
    faction: weighted(s.faction, s.inner),
    food: weighted(s.food, s.inner),
    coalShort: s.coalHalved,
    equipment: 0 - weighted(s.equipmentLost, s.units + s.equipmentLost),
    commander,
    total: mulWide(s.total, commander),
  }
}

/**
 * The power ratio attacker ÷ defender held within 1/limit..limit: limit when the defender has none,
 * 1/limit when the attacker has none, 1 when neither.
 */
export function lossRatio(rules: GameRules, attacker: Fixed, defender: Fixed): Fixed {
  const limit = rules.military.battle.ratioLimit
  const least = ratio(ONE, limit)
  if (attacker === 0 && defender === 0) return ONE
  if (defender === 0) return limit
  if (attacker === 0) return least
  return Math.min(limit, Math.max(least, ratio(attacker, defender)))
}

/**
 * The side's armies after a day's losses at `rate` (a share of each regiment's soldiers, elite × (1 −
 * cut)), and the soldiers lost.
 */
export function takeLosses(
  rules: GameRules,
  armies: readonly Army[],
  rate: Fixed,
): { armies: Army[]; lost: Fixed } {
  const kept = ONE - rules.military.battle.eliteLossCut
  let lost = 0
  const after = armies.map((army) => ({
    ...army,
    regiments: army.regiments.map((r) => {
      const share = unitOf(rules, r.unit).elite ? mul(rate, kept) : rate
      const loss = Math.min(r.soldiers, mul(r.soldiers, share))
      lost += loss
      return loss === 0 ? r : { ...r, soldiers: r.soldiers - loss }
    }),
  }))
  return { armies: after, lost }
}

/**
 * The part of the morale `side` loses today (`battle.day` is today's day) that comes from the enemy's
 * regiments: each tagged regiment's extra × the side's elite and base factor (by its regiments' soldiers).
 */
export function moraleExtra(
  state: GameState,
  rules: GameRules,
  battle: Battle,
  side: BattleSideId,
): Fixed {
  const b = rules.military.battle
  let points = 0
  const enemyRegiments = standing(sideArmies(state, battle, otherSide(side)))
  for (const [tag, damage] of Object.entries(b.moraleDamage)) {
    if (damage.days !== null && battle.day > damage.days) continue
    const count = enemyRegiments.filter((r) => unitOf(rules, r.unit).tags.includes(tag)).length
    points += damage.points * count
  }
  if (points === 0) return 0
  let soldiers = 0
  let weighted = 0
  for (const r of standing(sideArmies(state, battle, side))) {
    const unit = unitOf(rules, r.unit)
    const factor = unit.elite
      ? b.extraDamage.elite
      : unit.class === 'base'
        ? b.extraDamage.base
        : ONE
    soldiers += r.soldiers
    weighted += mul(r.soldiers, factor)
  }
  const factor = soldiers === 0 ? ONE : ratio(weighted, soldiers)
  return mul(points, factor)
}

/**
 * Morale points `side` loses today: drain × enemy ÷ own power, held within 1/ratioLimit..ratioLimit as losses
 * are (all its morale when its own power is 0), plus its moraleExtra.
 */
export function moraleLoss(
  state: GameState,
  rules: GameRules,
  battle: Battle,
  side: BattleSideId,
  own: Fixed,
  enemy: Fixed,
): Fixed {
  const b = rules.military.battle
  const all = sideMorale(state, rules, battle, side).morale
  const base = own === 0 ? all : mulWide(b.moraleDrain, lossRatio(rules, enemy, own))
  return Math.max(base, 0) + moraleExtra(state, rules, battle, side)
}
