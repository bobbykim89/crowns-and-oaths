import { GraphicsContext } from 'pixi.js'
import { expect, test } from 'vitest'
import type { Piece } from '../data/map/trace'
import { drawProvinceShape } from './province-shape'

const square = (x: number, y: number, s: number) =>
  [
    [x, y],
    [x + s, y],
    [x + s, y + s],
    [x, y + s],
  ] as const

/** The fills a context holds, each with the number of holes cut from it. */
function fills(context: GraphicsContext): number[] {
  return context.instructions
    .filter((i) => i.action === 'fill')
    .map((i) => {
      const hole = (i.data as { hole?: { shapePath: { shapePrimitives: unknown[] } } }).hole
      return hole ? hole.shapePath.shapePrimitives.length : 0
    })
}

test('each piece gets exactly its own holes, even when a later piece has several', () => {
  const island: Piece = { outer: square(100, 100, 10), holes: [] }
  const mainland: Piece = {
    outer: square(0, 0, 50),
    holes: [square(5, 5, 5).toReversed(), square(20, 20, 10).toReversed()],
  }
  const context = new GraphicsContext()
  drawProvinceShape(context, [island, mainland])
  expect(fills(context)).toEqual([0, 2])
})

test('a piece with one hole and a piece with none', () => {
  const context = new GraphicsContext()
  drawProvinceShape(context, [
    { outer: square(0, 0, 50), holes: [square(5, 5, 5).toReversed()] },
    { outer: square(100, 100, 10), holes: [] },
  ])
  expect(fills(context)).toEqual([1, 0])
})
