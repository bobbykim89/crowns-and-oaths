import {
  answerSite,
  addBuilding,
  fullStaff,
  applyCommand,
  bonusesOf,
  hasTreaty,
  addPirateFleet,
  applyEffects,
  declareWar,
  fixed,
  monthsToDays,
  NO_TARGETS,
  relationOf,
  seaRouteZones,
  withRelationChange,
  type GameRules,
  type ColonyResponse,
  type GameState,
  type StockId,
  type ProposedTreaty,
  atWar,
  warsOf,
  withTreaty,
  withWar,
  withFleets,
  cedeProvince,
  toDayNumber,
} from '../sim'

// End-to-end tests check navigation without reading pixels: an `e2e` build (`pnpm build:e2e`) exposes the
// camera as `globalThis.__e2e`. Production builds never install it, and Vite drops the code from them.

export interface E2EHook {
  camera(): { zoom: number; centerX: number; centerY: number }
  /** The province the map is highlighting under the cursor, or null. */
  hoveredProvince(): number | null
  /** An army counter's or battle marker's centre in window coordinates, or null when it has none. */
  counterAt(id: string): { x: number; y: number } | null
  /** A province's centre in window coordinates, or null for an unknown key. */
  provinceCentre(key: string): { x: number; y: number } | null
}

/**
 * The rules an e2e build plays by: no event rolls of its own (a 1 in 10^15 daily chance), no yearly events
 * scheduled (a test can still fire one through the hook), and no deaths or births in the royal families, so a
 * test that runs the clock is never held by a pop-up it didn't fire. Other builds get `rules` unchanged.
 */
/** Whether a new game starts with the AI playing the other countries: always, but in e2e builds. */
export function aiAtStart(mode: string = import.meta.env.MODE): boolean {
  return mode !== 'e2e'
}

/** `state` with the AI switched on or off: an e2e test turns it on when it means to watch it. */
export function withAi(state: GameState, on: boolean): GameState {
  return { ...state, ai: on }
}

export function e2eRules(rules: GameRules, mode: string = import.meta.env.MODE): GameRules {
  if (mode !== 'e2e') return rules
  const { dynasty } = rules
  return {
    ...rules,
    events: {
      ...rules.events,
      oneInDays: 1e15,
      rolls: Object.fromEntries(
        Object.keys(rules.events.rolls).map((name) => [name, { oneInDays: 1e15 }]),
      ),
      events: rules.events.events.map((event) => {
        const unscheduled = { ...event }
        delete unscheduled.yearly
        return unscheduled
      }),
    },
    // No pirates but the ones a test places.
    navy: { ...rules.navy, pirates: { ...rules.navy.pirates, spawnChance: 0 } },
    // No deaths or births, so a test that runs the clock is never held by a family pop-up.
    dynasty: {
      ...dynasty,
      death: dynasty.death.map((band) => ({ ...band, chance: 0 })),
      childDeath: 0,
      birth: { ...dynasty.birth, chance: 0 },
    },
  }
}

/**
 * What an e2e test may do to the game: fire an event for the player now, put a province in revolt, set the
 * player's relationship with a country, grant the player a claim, or set the war's battle points.
 */
export interface E2EGameHook {
  fireEvent(event: string, province: string | null): void
  revolt(province: string): void
  relation(country: string, points: number): void
  claim(country: string): void
  battlePoints(points: number): void
  /** Every one of the player's ship orders and refits done tomorrow. */
  finishShips(): void
  /** One of the player's stocks set to `amount`. */
  stock(stock: StockId, amount: number): void
  /** A pirate fleet of `ships` in `zone`. */
  pirates(zone: string, ships: number): void
  /** Every fleet but the player's taken out of `zone`. */
  clearZone(zone: string): void
  /** The sea zones the player's route to `partner` sails, or [] when it doesn't sail. */
  routeZones(partner: string): string[]
  /** The player at war with `country`, as declared. */
  war(country: string): void
  /** The player's research pool set to `amount`. */
  researchPool(amount: number): void
  /** `project` finished at once for the player, its bonuses and all. */
  finishResearch(project: string): void
  /** A finished `building` added to `province`, fully staffed if `staffed`. */
  building(province: string, building: string, staffed?: boolean): void
  /**
   * The player's site in `province` moved on: an exploration answered `response` at once; with null, a
   * running stage (exploring or settling) finishes tomorrow.
   */
  finishSite(province: string, response: ColonyResponse | null): void
  /** Switches the AI on or off. */
  setAi(on: boolean): void
  /** The player allied with `country`. */
  alliance(country: string): void
  /** `attacker` declares war on `target` now. */
  declare(attacker: string, target: string): void
  /** `from` proposes `treaty` to the player now, its embassy with the player signed first when it needs one. */
  propose(from: string, treaty: ProposedTreaty): void
  /** Every province the player owns ceded to nobody: the realm falls at the day's end. */
  fall(): void
  /** The day set to 31 December 499: the next day asks the year-500 question. */
  yearEnd(): void
  /** `province` handed to the player as a fresh conquest. */
  cede(province: string): void
  /** `province` broken away: ceded to nobody, remembering whose core it was. */
  breakAway(province: string): void
  /** The player's non-core `province` may start integrating today. */
  integrableNow(province: string): void
  /** The running integration in `province` completes tomorrow. */
  finishIntegration(province: string): void
}

/** `state` with every province `player` owns ceded to nobody, as `fall`. */
export function withoutLand(state: GameState, rules: GameRules, player: string): GameState {
  return Object.entries(state.provinces)
    .filter(([, p]) => p.owner === player)
    .reduce((s, [key]) => cedeProvince(s, rules, key, null), state)
}

/** `state` on 31 December 499, as `yearEnd`. */
export function atYearEnd(state: GameState, rules: GameRules): GameState {
  return { ...state, day: toDayNumber(rules.calendar, { year: 499, month: 12, day: 31 }) }
}

/** `state` with `province`'s conquest free to start integrating today, as `integrableNow`; unchanged for a core. */
export function integrableNow(state: GameState, province: string): GameState {
  const here = state.provinces[province]
  if (!here?.conquest) return state
  return {
    ...state,
    provinces: {
      ...state.provinces,
      [province]: { ...here, conquest: { ...here.conquest, integrateOn: state.day } },
    },
  }
}

/** `state` with the integration running in `province` due tomorrow, as `finishIntegration`; unchanged for none. */
export function integrationDue(state: GameState, rules: GameRules, province: string): GameState {
  const here = state.provinces[province]
  const running = here?.conquest?.integration
  if (!here?.conquest || !running) return state
  const days = monthsToDays(rules, running.months) - 1
  return {
    ...state,
    provinces: {
      ...state.provinces,
      [province]: { ...here, conquest: { ...here.conquest, integration: { ...running, days } } },
    },
  }
}

/** `state` with `province` ceded to nobody, as `breakAway`: unowned land that remembers whose core it was. */
export function withBrokenAway(state: GameState, rules: GameRules, province: string): GameState {
  return cedeProvince(state, rules, province, null)
}

/** `state` with `player`'s site in `province` moved on, as `finishSite`; unchanged for another's or none. */
export function withSiteDue(
  state: GameState,
  rules: GameRules,
  player: string,
  province: string,
  response: ColonyResponse | null,
): GameState {
  const site = state.colonization[province]
  if (site?.country !== player) return state
  if (response !== null) return answerSite(state, rules, province, response)
  if (site.until === null) return state
  return {
    ...state,
    colonization: { ...state.colonization, [province]: { ...site, until: state.day + 1 } },
  }
}

/** `state` with a pirate fleet of `ships` in `zone`; unchanged for an unknown zone. */
export function withPirates(
  state: GameState,
  rules: GameRules,
  zone: string,
  ships: number,
): GameState {
  if (!rules.seas.some((z) => z.key === zone)) return state
  return addPirateFleet(state, rules, zone, ships)
}

/** `state` with every fleet of a country other than `player` in `zone` taken off the map. */
export function withoutOthersIn(state: GameState, zone: string, player: string): GameState {
  const gone = Object.values(state.navy.fleets).filter(
    (f) => f.place === zone && f.country !== player,
  )
  if (gone.length === 0) return state
  return withFleets(state, Object.fromEntries(gone.map((f) => [f.id, null])))
}

/** The sea zones `player`'s route to `partner` sails, in order; [] when it goes by land or not at all. */
export function routeZonesTo(
  state: GameState,
  rules: GameRules,
  player: string,
  partner: string,
): string[] {
  return [...(seaRouteZones(state, rules, player, partner)?.zones ?? [])]
}

/** `state` with `player`'s `stock` at `amount`. */
export function withStock(
  state: GameState,
  player: string,
  stock: StockId,
  amount: number,
): GameState {
  const country = state.countries[player]
  if (!country) return state
  return {
    ...state,
    countries: {
      ...state.countries,
      [player]: { ...country, stock: { ...country.stock, [stock]: fixed(amount) } },
    },
  }
}

/** `state` with `player`'s research pool at `amount`. */
export function withResearchPool(state: GameState, player: string, amount: number): GameState {
  const here = state.research[player]
  if (!here) return state
  return { ...state, research: { ...state.research, [player]: { ...here, pool: fixed(amount) } } }
}

/** `state` with `project` finished for `player`, its bonuses with it; unchanged when unknown or done. */
export function withProjectFinished(
  state: GameState,
  rules: GameRules,
  player: string,
  project: string,
): GameState {
  const here = state.research[player]
  if (!here || here.finished.includes(project)) return state
  if (!rules.research.projects.some((p) => p.id === project)) return state
  const finished = [...here.finished, project]
  // A project being researched leaves its category's slot.
  const active = Object.fromEntries(Object.entries(here.active).filter(([, id]) => id !== project))
  return {
    ...state,
    research: {
      ...state.research,
      [player]: { ...here, finished, active, ...bonusesOf(rules, finished) },
    },
  }
}

/** `state` with a finished `building` in `province`: fully staffed by `rules` if given, else empty. */
export function withBuilding(
  state: GameState,
  province: string,
  building: string,
  rules?: GameRules,
): GameState {
  const here = state.provinces[province]
  if (!here) return state
  const built = addBuilding(here, building)
  const free = here.slaves - here.staff.reduce((sum, s) => sum + s.slaves, 0)
  return {
    ...state,
    provinces: {
      ...state.provinces,
      [province]: rules
        ? { ...built, staff: [...here.staff, fullStaff(rules, building, free)] }
        : built,
    },
  }
}

/** `state` with every one of `player`'s ship orders and refits due tomorrow. */
export function withShipsDue(state: GameState, player: string): GameState {
  const due = <T extends { country: string; daysLeft: number }>(list: readonly T[]) =>
    list.map((x) => (x.country === player ? { ...x, daysLeft: 1 } : x))
  return {
    ...state,
    navy: { ...state.navy, orders: due(state.navy.orders), refits: due(state.navy.refits) },
  }
}

/** `state` with `player`'s relationship with `country` at `points`, as months of actions would leave it. */
export function withRelationTo(
  state: GameState,
  player: string,
  country: string,
  points: number,
): GameState {
  return withRelationChange(
    state,
    player,
    country,
    fixed(points) - relationOf(state, player, country),
  )
}

/** `state` with `player` holding a claim on `country`, as a justification ends: for its years. */
export function withClaimOn(
  state: GameState,
  rules: GameRules,
  player: string,
  country: string,
): GameState {
  const until = state.day + monthsToDays(rules, rules.military.war.claims.years * 12)
  return {
    ...state,
    war: { ...state.war, claims: [...state.war.claims, { country: player, on: country, until }] },
  }
}

/** `state` with `player` at war with `country`, declared as the diplomacy panel does; unchanged at war already. */
export function withWarOn(
  state: GameState,
  rules: GameRules,
  player: string,
  country: string,
): GameState {
  if (warsOf(state, player).length > 0) return state
  return declareWar(state, rules, player, country)
}

/** `state` with an alliance between `player` and `country`, signed at no cost. */
export function withAllianceTo(
  state: GameState,
  rules: GameRules,
  player: string,
  country: string,
): GameState {
  return withTreaty(state, rules, 'alliance', player, country)
}

/**
 * `state` with `from` proposing `treaty` to `player`, as its AI would: an embassy from `from` signed first when
 * the treaty needs one; unchanged when the proposal is refused.
 */
export function withProposal(
  state: GameState,
  rules: GameRules,
  player: string,
  from: string,
  treaty: ProposedTreaty,
): GameState {
  let s = state
  if (
    rules.diplomacy.treaties[treaty].needsEmbassy &&
    !hasTreaty(s, rules, 'embassy', from, player)
  ) {
    const embassy = {
      kind: 'embassy' as const,
      from,
      to: player,
      since: s.day,
      until: null,
      rulers: null,
    }
    s = { ...s, diplomacy: { ...s.diplomacy, treaties: [...s.diplomacy.treaties, embassy] } }
  }
  const result = applyCommand(s, rules, from, { type: 'propose', target: player, treaty })
  return result.ok ? result.state : state
}

/** `state` with `attacker` declaring war on `target` at once, as its AI would; unchanged when they fight. */
export function withDeclared(
  state: GameState,
  rules: GameRules,
  attacker: string,
  target: string,
): GameState {
  if (atWar(state, attacker, target)) return state
  return declareWar(state, rules, attacker, target)
}

/** `state` with the war's battle points at `points`, as months of battles would leave them; unchanged at peace. */
export function withBattlePoints(state: GameState, points: number): GameState {
  const current = state.player === null ? undefined : warsOf(state, state.player)[0]
  if (!current) return state
  return withWar(state, { ...current, battles: fixed(points) })
}

/**
 * `state` with `province` in revolt as event `event`'s revolt effect starts one: held by its stability
 * modifier, so it lasts past the next 1st (rebels rise for it the next day). Unchanged for an unknown or
 * unowned province.
 */
export function inRevolt(
  state: GameState,
  rules: GameRules,
  province: string,
  event: string,
): GameState {
  const owner = state.provinces[province]?.owner ?? null
  if (owner === null || !state.provinces[province] || !state.countries[owner]) return state
  return applyEffects(state, rules, owner, { ...NO_TARGETS, province }, [{ kind: 'revolt' }], {
    from: 'event',
    id: event,
  }).state
}

/** Installs `hook` as `globalThis.__e2eGame` in e2e builds only. Returns a function that removes it. */
export function installE2EGameHook(
  hook: E2EGameHook,
  mode: string = import.meta.env.MODE,
): () => void {
  if (mode !== 'e2e') return () => {}
  Object.assign(globalThis, { __e2eGame: hook })
  return () => {
    delete (globalThis as { __e2eGame?: E2EGameHook }).__e2eGame
  }
}

/** Installs `hook` as `globalThis.__e2e` in e2e builds only. Returns a function that removes it. */
export function installE2EHook(hook: E2EHook, mode: string = import.meta.env.MODE): () => void {
  if (mode !== 'e2e') return () => {}
  Object.assign(globalThis, { __e2e: hook })
  return () => {
    delete (globalThis as { __e2e?: E2EHook }).__e2e
  }
}
