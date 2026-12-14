---
title: Treaties
topic: diplomacy
order: 3
keywords: treaty, treaties, embassy, pact, non-aggression, defensive pact, customs union, alliance, royal marriage, embargo, accept, refuse, break, federation
---

Treaties are agreements between two countries. Propose one from the Diplomacy panel ({key:panel.diplomacy}):
the other country answers at once.

## The treaties

| Treaty              | Cost | Needs                                               | Weighed against | What it does                                                     |
| ------------------- | ---- | --------------------------------------------------- | --------------- | ---------------------------------------------------------------- |
| Embassy             | 30   | —                                                   | 50              | +5% diplomatic power a day; one-time actions there cost 25% less |
| Non-aggression pact | 20   | Your embassy                                        | 50              | Lasts 4 years. No war between you (Phase 9)                      |
| Defensive pact      | 30   | Your embassy                                        | 60              | Joins the other's defensive wars (Phase 9)                       |
| Customs union       | 30   | Your embassy; relationship 50 or more               | 60              | [Trade routes](wiki:trade-routes) between you grow 50% faster    |
| Alliance            | 50   | Your embassy                                        | 80              | Called to each other's wars (Phase 9)                            |
| Royal marriage      | 20   | Your embassy; two ruling families, neither an order | 60              | +15 to your relationship's baseline while both rulers reign      |

Costs are diplomatic power, paid when the treaty is signed. An embassy is yours alone: yours in Leon is not
Leon's with you. Every other treaty counts for both sides.

## Will they accept?

The other country adds up a few factors. At 0 or more it accepts; below 0 it refuses, and the button is
greyed with "Won't accept" and the total. Hover a proposal to see each factor.

| Factor                                        | Value                                             |
| --------------------------------------------- | ------------------------------------------------- |
| Relationship                                  | Your relationship minus the treaty's number above |
| Their attitude toward you at the start        | Friendly +10, neutral 0, hostile −20              |
| Your embassy with them                        | +5                                                |
| Their embassy with you                        | +5                                                |
| Fellow members of the Northern Federation     | +20                                               |
| An alliance with an empire                    | −50                                               |
| Alliances they already have (for an alliance) | −10 each                                          |
| You embargo them                              | −100                                              |

The relationship counts in whole points: at 79.75 an alliance's relationship factor is −1. So a proposal a
little short of its number can still be accepted with other factors in its favour.

## Ending a treaty

**Breaking** a non-aggression pact, defensive pact, customs union, alliance or royal marriage costs 30 with
the partner and 5 with every other country. **Closing** an embassy is free.

Some treaties end by themselves, without a penalty, and a notice tells you:

- A **non-aggression pact** ends after 4 years. You can sign it again.
- A **customs union** breaks on the 1st of a month when your relationship has fallen below 50. For the same
  reason it can't be proposed below 50.
- A **royal marriage** ends when either ruler who made it leaves the throne (see
  [Succession](wiki:succession)).

## Embargoes

An **embargo** is yours alone and needs no answer: it costs 10 diplomatic power and needs your relationship
below 30. It stops all [trade](wiki:trade) between you, in both directions. While you embargo a country it won't accept
your proposals. Lifting it is free.

## The Northern Federation

Seirone, the Dagorians, the White Mountain, Ipiron and Sarga form the [Northern Federation](wiki:federation).
While they are members they have a defensive pact and a customs union with each other: the panel shows them
as "Federation", and they can't be proposed or broken. Their embassies with each other are open from the
start.

## In war

Declaring [war](wiki:war) on a country you have an alliance, defensive pact or non-aggression pact with is
refused until you break the treaty. When a war starts, every treaty between countries on opposite sides
ends with no breaking penalty: embassies close, and pacts, customs unions, alliances and royal marriages
end. Proposals between them are refused until the peace. Embargoes stay, and may still be set.
