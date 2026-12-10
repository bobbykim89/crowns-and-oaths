// The navy's rules: the sea zones fleets sail.

/** A sea zone as the rules see it. */
export interface SeaZoneRules {
  key: string
  /** Coastal when it touches any land province, deep otherwise. */
  kind: 'coastal' | 'deep'
  /** Its sea neighbours' keys, in map order. */
  neighbors: readonly string[]
  /** The land provinces it touches, in map order. */
  touches: readonly string[]
  /** Its body of water, named by its first sea zone's key in map order (as ProvinceRules.waters). */
  water: string
}
