import type { FillInput, GraphicsContext } from 'pixi.js'
import type { Piece } from '../data/map/trace'

/**
 * Draws a province's pieces, filled white (the map colors them by tint) unless `style` says otherwise, each
 * with its holes cut out.
 * All of a piece's holes are cut at once: PixiJS's cut() adds a second hole to the fill before the last
 * one too, which would punch a piece's hole into the province's previous piece.
 */
export function drawProvinceShape(
  context: GraphicsContext,
  pieces: readonly Piece[],
  style: FillInput = 0xffffff,
): void {
  for (const piece of pieces) {
    context.poly(piece.outer.flat()).fill(style)
    if (piece.holes.length === 0) continue
    for (const hole of piece.holes) context.poly(hole.flat())
    context.cut()
  }
}
