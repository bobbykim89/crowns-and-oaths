// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { measureCover } from './map-cover'

const rect = (left: number, right: number) => ({ left, right }) as DOMRect

/** A map area spanning `left`..`right`, holding panels marked with the side they cover and their extent. */
function area(left: number, right: number, panels: [string, number, number][] = []): Element {
  const main = document.createElement('main')
  main.getBoundingClientRect = () => rect(left, right)
  for (const [side, from, to] of panels) {
    const aside = document.createElement('aside')
    aside.dataset.mapCover = side
    aside.getBoundingClientRect = () => rect(from, to)
    main.append(aside)
  }
  return main
}

test('no marked panels cover nothing', () => {
  expect(measureCover(area(0, 1600))).toEqual({ left: 0, right: 0 })
})

test('a left panel covers to its right edge, a right panel from its left edge', () => {
  const a = area(0, 1600, [
    ['left', 0, 281],
    ['right', 840, 1600],
  ])
  expect(measureCover(a)).toEqual({ left: 281, right: 760 })
})

test('measures relative to the area, which need not start at the window edge', () => {
  expect(measureCover(area(100, 1700, [['left', 100, 381]]))).toEqual({ left: 281, right: 0 })
})
