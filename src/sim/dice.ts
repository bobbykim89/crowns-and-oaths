// Seeded dice for the game rules. The generator's whole state is four numbers kept inside the game state,
// so a saved game resumes the same rolls and a replay from the same seed rolls the same dice.
// The generator is sfc32 (Chris Doty-Humphrey's Small Fast Counting generator), seeded with splitmix32.
// Every step uses 32-bit integer maths (Math.imul, >>> 0), so results match on every JS engine.

/** Four unsigned 32-bit integers. Plain data: it survives JSON. */
export type DiceState = readonly [number, number, number, number]

function sfc32(s: DiceState): [output: number, next: DiceState] {
  const [a, b, c, d] = s
  const t = (((a + b) | 0) + d) | 0
  const nextC = (((c << 21) | (c >>> 11)) + t) | 0
  return [t >>> 0, [(b ^ (b >>> 9)) >>> 0, (c + (c << 3)) >>> 0, nextC >>> 0, (d + 1) >>> 0]]
}

/** The dice for a new game. The same seed always gives the same rolls. */
export function seedDice(seed: number): DiceState {
  let x = seed | 0
  const words: number[] = []
  for (let i = 0; i < 4; i++) {
    x = (x + 0x9e3779b9) | 0
    let z = x ^ (x >>> 16)
    z = Math.imul(z, 0x21f0aaad)
    z ^= z >>> 15
    z = Math.imul(z, 0x735a2d97)
    z ^= z >>> 15
    words.push(z >>> 0)
  }
  let state = words as unknown as DiceState
  // The first outputs of a freshly seeded sfc32 are poorly mixed; skip them.
  for (let i = 0; i < 12; i++) state = sfc32(state)[1]
  return state
}

/** A number from 0 (inclusive) to 1 (exclusive), and the dice after the roll. */
export function nextFloat(dice: DiceState): [value: number, next: DiceState] {
  const [out, next] = sfc32(dice)
  return [out / 2 ** 32, next]
}

/** A roll of a die with `sides` faces: 1 to `sides`. */
export function rollDie(dice: DiceState, sides: number): [value: number, next: DiceState] {
  const [f, next] = nextFloat(dice)
  return [1 + Math.floor(f * sides), next]
}
