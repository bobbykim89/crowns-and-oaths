import type { Text } from '../data/localization'
import type { Point } from '../input/camera'
import {
  blockRefusal,
  cargoNeed,
  cargoOf,
  cargoShare,
  commandRefusal,
  isActive,
  isDormant,
  merchantsOf,
  merchantsStat,
  middlemanPrices,
  editCost,
  monthlyCapacity,
  mulWide,
  openingCost,
  routePrice,
  ratio,
  routeNeed,
  seaRouteZones,
  routeBlock,
  routeEnds,
  toNumber,
  TRADE_GOODS,
  type Command,
  type Fixed,
  type GameRules,
  type GameState,
  type Refusal,
  type Route,
  type TradeGood,
} from '../sim'
import { refusalText } from './event-view'
import { researchNotes } from './research-view'
import { factionNotes } from './faction-text'
import { MERCHANT_COUNT, ROUTE_CARGO, routeFullKey, routeWhatKey, UI_TEXT } from './text-keys'
import {
  dealPriceText,
  dealRows,
  endLandings,
  endPricesText,
  endsText,
  forecastLines,
  landingText,
  noGainText,
  type DealRow,
} from './trade-deals'
import type { DealFilter, RouteEdit, TradeDraft } from './ui-state'
import { countryName as styledName } from './country-name'

// The Trade panel and the map's trade lines, worked out from the game state as plain strings.

export interface TradeAction {
  label: string
  command: Command
  /** The reason it can't be used, or null. */
  disabled: string | null
  /** Lines joined by "\n": what it does, then the reason it can't. */
  tooltip: string
  testId: string
}

export interface RouteRow {
  id: string
  /** "Leon", "Kivela" or, for a middleman route, "Taluvar → Seirone". */
  name: string
  /** "Buy luxuries", "Sell food", "Middleman: luxuries" or "Domestic". */
  what: string
  /** "2 merchants". */
  merchants: string
  /**
   * "Trade relationship 34 → 41 gold a month" (the capacity at today's relationship and price; a middleman route's is
   * what the difference in price would earn on it).
   */
  relationship: string
  /** What a unit costs on it: "Price 0.36 (scarce)", or at both ends: "Price 0.070 → 0.27"; null for a domestic route. */
  price: string | null
  /** Last month's lines: "Luxuries +62, Gold -6, Tariff +1"; domestic: "Tax +5%"; '' before a month ends. */
  lastMonth: string
  /** Why it moved less than its capacity, or why it is blocked, or "Stopped"; null when it runs full. */
  note: string | null
  /** "Needs 3 cargo ships"; null for a route that isn't by sea or needs none. */
  cargo: string | null
  /** "Lands at Paschimar, then overland", for each end that isn't reached at a port or by land alone. */
  landing: readonly string[]
  /** Stop or resume, close, add and remove a merchant. */
  actions: readonly TradeAction[]
  /** What Edit starts the editor from: its good and direction; null for a domestic or a middleman route. */
  edit: { good: TradeGood; direction: 'buy' | 'sell' } | null
  /** The open editor, on this route only. */
  editor: RouteEditor | null
}

/** A route's editor: the goods to choose from, the choice so far, and Change with its cost. */
export interface RouteEditor {
  goods: readonly { id: TradeGood; name: string }[]
  good: TradeGood
  direction: 'buy' | 'sell'
  apply: TradeAction
}

export interface TradeView {
  /** "Merchants 3 of 3 working". */
  merchants: string
  /** "Cargo 14 of 16 needed: 88% of sea trade moves"; null when no route needs cargo ships. */
  cargo: string | null
  routes: readonly RouteRow[]
  /** The routes we could open, best first, as the filter narrows them. */
  deals: readonly DealRow[]
  dealFilter: DealFilter
  /** Each good, and whether other countries' routes may sell it to us. */
  imports: readonly { good: TradeGood; name: string; accepted: boolean; action: TradeAction }[]
  /** The research in merchants, capacity, tariffs and growth: "Merchant Charters I: Merchant guild merchants +1". */
  research: readonly string[]
  /** The faction's hold on trade income: "Merchant Council −20%". */
  faction: readonly string[]
  newRoute: {
    /** Country IDs, then "province:<key>" as "Domestic: Kivela". */
    partners: readonly { value: string; label: string }[]
    /** The countries alone, for a middleman route's seller and buyer. */
    countries: readonly { value: string; label: string }[]
    goods: readonly { value: TradeGood; label: string }[]
    /** The draft, its partner filled in with the first when null, or its seller and buyer with the first two. */
    draft: TradeDraft
    /** What the draft's route would bring, line by line; empty for a domestic one or an unreachable partner. */
    forecast: readonly string[]
    /** "Open (-26 gold)". */
    open: TradeAction
  }
}

/** A refusal as text, its country ID (if any) turned into the country's name. */
export function tradeRefusalText(game: GameState, text: Text, refusal: Refusal): string {
  const { country } = refusal.params
  if (country === undefined) return refusalText(text, refusal)
  return refusalText(text, {
    ...refusal,
    params: { ...refusal.params, country: styledName(game, text, country) },
  })
}

/** The Trade panel for `player`, with the new route as `draft` has it so far, and `edit`'s route's editor. */
export function tradeView(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  draft: TradeDraft,
  edit: RouteEdit | null = null,
  dealFilter: DealFilter = { good: null, direction: null },
): TradeView {
  if (!game.countries[player]) throw new Error(`no country "${player}"`)
  const { t } = text
  const whole = (n: number) => text.number(n, { decimals: 0 })
  const signed = (f: Fixed) => text.number(toNumber(f), { decimals: 1, signed: true })
  const countryName = (c: string) => styledName(game, text, c)
  const provinceName = (p: string) => t(`province.${p}.name`)

  const action = (
    label: string,
    command: Command,
    testId: string,
    lines: readonly string[],
  ): TradeAction => {
    const refusal = commandRefusal(game, rules, player, command)
    const disabled = refusal === null ? null : tradeRefusalText(game, text, refusal)
    const tooltip = disabled === null ? lines : [...lines, disabled]
    return { label, command, disabled, tooltip: tooltip.join('\n'), testId }
  }

  const note = (route: Route): string | null => {
    if (route.stopped) return t(UI_TEXT.tradeStopped)
    if (route.kind === 'domestic') return null
    for (const end of routeEnds(route)) {
      const block = routeBlock(game, rules, player, end)
      if (block !== null) return tradeRefusalText(game, text, blockRefusal(rules, block, end))
    }
    if (route.kind === 'middleman') {
      const buyer = countryName(route.buyer)
      switch (route.limit) {
        case 'cargo':
          return t(UI_TEXT.tradeNoCargo)
        case 'spare':
          return t(UI_TEXT.tradeNoSpare, { country: countryName(route.seller) })
        case 'wants':
          return t(routeFullKey(route.good), { country: buyer })
        case 'price':
          return noGainText(game, text, route)
        case 'gold':
          return t(UI_TEXT.tradeCantPay, { country: buyer })
        case null:
          return null
      }
    }
    const country = countryName(route.partner)
    const sells = route.direction === 'sell'
    switch (route.limit) {
      case 'cargo':
        return t(UI_TEXT.tradeNoCargo)
      case 'spare':
        return sells ? t(UI_TEXT.tradeOurNoSpare) : t(UI_TEXT.tradeNoSpare, { country })
      case 'wants':
        return t(routeFullKey(route.good), { country })
      case 'gold':
        return sells ? t(UI_TEXT.tradeCantPay, { country }) : t(UI_TEXT.tradeNotEnoughGold)
      // Only a middleman has two prices.
      case 'price':
      case null:
        return null
    }
  }

  const lastMonth = (route: Route): string => {
    if (route.kind === 'domestic') {
      return t(UI_TEXT.tradeDomesticTax, { value: whole(toNumber(rules.trade.domestic.tax) * 100) })
    }
    const month = route.lastMonth
    if (month === null) return ''
    return t(UI_TEXT.tradeLastMonth, {
      good: t(`trade.good.${route.good}.name`),
      // A middleman's goods pass through: neither gained nor lost.
      moved:
        route.kind === 'middleman'
          ? whole(toNumber(month.moved))
          : signed(route.direction === 'buy' ? month.moved : -month.moved),
      gold: signed(month.gold),
      tariff: signed(month.tariff),
    })
  }

  const routeAction = (
    route: Route,
    kind: 'stop' | 'resume' | 'close' | 'addMerchant' | 'removeMerchant',
    label: string,
    testId: string,
    tooltip: string,
  ) =>
    action(t(label), { type: 'routeAction', route: route.id, action: kind }, testId, [t(tooltip)])

  const routeCargo = (r: Route) => {
    const need = routeNeed(game, rules, r)
    return need === 0 ? null : text.plural(ROUTE_CARGO, need, { count: need })
  }

  const editor = (r: Route): RouteEditor | null => {
    if (r.kind !== 'international' || edit === null || edit.route !== r.id) return null
    const cost = whole(toNumber(editCost(game, rules, player)))
    return {
      goods: TRADE_GOODS.map((g) => ({ id: g, name: t(`trade.good.${g}.name`) })),
      good: edit.good,
      direction: edit.direction,
      apply: action(
        t(UI_TEXT.tradeEditApply, { cost }),
        { type: 'editRoute', route: r.id, good: edit.good, direction: edit.direction },
        `trade-edit-apply-${r.id}`,
        [t(UI_TEXT.tradeEditApplyTooltip)],
      ),
    }
  }

  /** The gold a route's merchants could trade for a month at the price it trades at, or earn between two prices. */
  const goldCapacity = (r: Route): Fixed => {
    const capacity = monthlyCapacity(game, rules, r)
    if (r.kind === 'domestic') return capacity
    let price: Fixed
    if (r.kind === 'middleman') {
      const { buys, sells } = middlemanPrices(game, rules, player, r)
      price = Math.max(0, sells - buys)
    } else price = routePrice(game, rules, r)
    return mulWide(capacity, ratio(price, rules.trade.values[r.good]))
  }

  const routeName = (r: Route): string => {
    if (r.kind === 'domestic') return provinceName(r.province)
    return r.kind === 'middleman' ? endsText(game, text, r) : countryName(r.partner)
  }
  const routeWhat = (r: Route): string => {
    if (r.kind === 'domestic') return t(UI_TEXT.tradeDomestic)
    return t(routeWhatKey(r.kind === 'middleman' ? 'middleman' : r.direction, r.good))
  }
  const price = (r: Route): string | null => {
    if (r.kind === 'domestic') return null
    return t(UI_TEXT.tradeRoutePrice, {
      price:
        r.kind === 'middleman'
          ? endPricesText(text, middlemanPrices(game, rules, player, r))
          : dealPriceText(game, rules, text, r.partner, r.good, routePrice(game, rules, r)),
    })
  }
  const landings = (r: Route): readonly string[] => {
    if (r.kind === 'domestic') return []
    if (r.kind === 'middleman') return endLandings(game, rules, player, text, r)
    const landing = landingText(game, rules, player, text, r.partner)
    return landing === null ? [] : [landing]
  }

  const routes = game.trade.routes
    .filter((r) => r.owner === player)
    .map((r): RouteRow => ({
      id: r.id,
      name: routeName(r),
      what: routeWhat(r),
      merchants: text.plural(MERCHANT_COUNT, r.merchants, { count: r.merchants }),
      relationship: t(UI_TEXT.tradeRelationship, {
        value: whole(toNumber(r.relationship)),
        gold: whole(toNumber(goldCapacity(r))),
      }),
      price: price(r),
      lastMonth: lastMonth(r),
      note: note(r),
      cargo: routeCargo(r),
      landing: landings(r),
      edit: r.kind === 'international' ? { good: r.good, direction: r.direction } : null,
      editor: editor(r),
      actions: [
        r.stopped
          ? routeAction(
              r,
              'resume',
              UI_TEXT.tradeResume,
              `trade-resume-${r.id}`,
              UI_TEXT.tradeResumeTooltip,
            )
          : routeAction(
              r,
              'stop',
              UI_TEXT.tradeStop,
              `trade-stop-${r.id}`,
              UI_TEXT.tradeStopTooltip,
            ),
        routeAction(
          r,
          'close',
          UI_TEXT.tradeClose,
          `trade-close-${r.id}`,
          UI_TEXT.tradeCloseTooltip,
        ),
        routeAction(
          r,
          'addMerchant',
          r.kind === 'middleman' ? UI_TEXT.tradeAddPair : UI_TEXT.tradeAddMerchant,
          `trade-add-merchant-${r.id}`,
          r.kind === 'middleman' ? UI_TEXT.tradeAddPairTooltip : UI_TEXT.tradeAddMerchantTooltip,
        ),
        routeAction(
          r,
          'removeMerchant',
          r.kind === 'middleman' ? UI_TEXT.tradeRemovePair : UI_TEXT.tradeRemoveMerchant,
          `trade-remove-merchant-${r.id}`,
          r.kind === 'middleman'
            ? UI_TEXT.tradeRemovePairTooltip
            : UI_TEXT.tradeRemoveMerchantTooltip,
        ),
      ],
    }))

  const countries = rules.countries.filter(
    (c) => c !== player && game.countries[c] && !isDormant(game, rules, c),
  )
  const provinces = rules.provinces
    .filter((p) => game.provinces[p.key]?.owner === player)
    .map((p) => p.key)
  const countryOptions = countries.map((c) => ({ value: c, label: countryName(c) }))
  const partners = [
    ...countryOptions,
    ...provinces.map((p) => ({
      value: `province:${p}`,
      label: t(UI_TEXT.tradeDomesticPartner, { province: provinceName(p) }),
    })),
  ]
  const goods = TRADE_GOODS.map((g) => ({ value: g, label: t(`trade.good.${g}.name`) }))

  const filled = filledDraft(draft, countries)
  const command = openCommand(filled)
  const cost = whole(toNumber(openingCost(game, rules, player, filled.kind)))
  const open = action(t(UI_TEXT.tradeOpen, { cost }), command, 'trade-open', [
    t(UI_TEXT.tradeOpenTooltip, { cost }),
  ])

  const forecast =
    command.type === 'openDomesticRoute' ? [] : forecastLines(game, rules, player, text, command)
  const imports = TRADE_GOODS.map((good) => {
    const name = t(`trade.good.${good}.name`)
    const accepted = game.trade.imports[good]
    return {
      good,
      name,
      accepted,
      action: action(
        name,
        { type: 'acceptImports', good, accept: !accepted },
        `trade-import-${good}`,
        [t(UI_TEXT.tradeImportTooltip, { good: name })],
      ),
    }
  })

  const { total, working } = merchantsOf(game, rules, player)
  return {
    merchants: t(UI_TEXT.tradeMerchants, { working, total }),
    cargo: cargoText(game, rules, text, player),
    routes,
    deals: dealRows(game, rules, player, text, dealFilter),
    dealFilter,
    imports,
    research: researchNotes(
      game,
      rules,
      player,
      [
        ...rules.buildings.map((b) => merchantsStat(b.id)),
        'trade.capacity',
        'trade.domesticCapacity',
        'trade.tariffs',
        'seaTrade.tariffs',
        'seaTrade.growth',
      ],
      text,
    ),
    faction: factionNotes(game, rules, player, 'trade.income', text),
    newRoute: { partners, countries: countryOptions, goods, draft: filled, forecast, open },
  }
}

/** `draft` with the first of `countries` for a partner not chosen yet; a seller and a buyer get two different ones. */
function filledDraft(draft: TradeDraft, countries: readonly string[]): TradeDraft {
  if (draft.kind === 'domestic') return draft
  if (draft.kind === 'international')
    return { ...draft, partner: draft.partner ?? countries[0] ?? null }
  const other = (than: string | null) => countries.find((c) => c !== than) ?? null
  const seller = draft.seller ?? other(draft.buyer)
  return { ...draft, seller, buyer: draft.buyer ?? other(seller) }
}

/** The command that opens `draft`'s route. */
function openCommand(
  draft: TradeDraft,
): Extract<Command, { type: 'openRoute' | 'openMiddleman' | 'openDomesticRoute' }> {
  if (draft.kind === 'domestic') return { type: 'openDomesticRoute', province: draft.province }
  const { good } = draft
  if (draft.kind === 'middleman')
    return { type: 'openMiddleman', seller: draft.seller ?? '', buyer: draft.buyer ?? '', good }
  return { type: 'openRoute', partner: draft.partner ?? '', good, direction: draft.direction }
}

/** "Cargo 14 of 16 needed: 88% of sea trade moves"; null when no route of `player`'s needs cargo ships. */
export function cargoText(
  game: GameState,
  rules: GameRules,
  text: Text,
  player: string,
): string | null {
  const need = cargoNeed(game, rules, player)
  if (need === 0) return null
  return text.t(UI_TEXT.tradeCargo, {
    cargo: cargoOf(game, rules, player),
    need,
    share: Math.round(toNumber(cargoShare(game, rules, player)) * 100),
  })
}

/**
 * A route's path at sea: the owner's port, the sea zones it sails in order, and the port it lands at: the partner's, or
 * another's from which it goes on `overland`.
 */
export interface SeaPath {
  from: string
  zones: readonly string[]
  to: string
  overland: boolean
}

/** One of the map's trade lines: the partner it runs to, whether it runs, and its path at sea (null overland). */
export interface TradeLineRoute {
  partner: string
  active: boolean
  sea: SeaPath | null
}

/** The map's trade lines and domestic provinces, for the Trade routes mode. */
export function tradeLines(
  game: GameState,
  rules: GameRules,
  player: string,
): {
  routes: readonly TradeLineRoute[]
  domestic: readonly string[]
} {
  const mine = game.trade.routes.filter((r) => r.owner === player)
  return {
    // One to each end: a middleman route has two.
    routes: mine.flatMap((r) =>
      routeEnds(r).map((partner) => ({
        partner,
        active: isActive(game, rules, r),
        sea: seaRouteZones(game, rules, player, partner),
      })),
    ),
    domestic: mine.flatMap((r) => (r.kind === 'domestic' ? [r.province] : [])),
  }
}

/**
 * The points a trade line runs through, from each place's centre: port, sea zones, port for a sea route, and on to the
 * partner's capital from a landing port;
 * capital to capital overland. Empty when a place has no centre.
 */
export function tradeLinePoints(
  game: GameState,
  player: string,
  route: TradeLineRoute,
  centre: (key: string) => Point | null,
): Point[] {
  const capital = (country: string) => game.countries[country]?.capital ?? null
  const keys = route.sea
    ? [
        route.sea.from,
        ...route.sea.zones,
        route.sea.to,
        ...(route.sea.overland ? [capital(route.partner)] : []),
      ]
    : [capital(player), capital(route.partner)]
  const points: Point[] = []
  for (const key of keys) {
    const at = key === null ? null : centre(key)
    if (!at) return []
    points.push(at)
  }
  return points
}
