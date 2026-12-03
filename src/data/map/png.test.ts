import { encode } from 'fast-png'
import { expect, test } from 'vitest'
import { decodeProvinceImage, type ImageResult } from './png'

const FILE = 'map/provinces.png'

const rgb = (bytes: number[], width: number, height = 1) =>
  encode({ width, height, data: new Uint8Array(bytes), channels: 3, depth: 8 })

function pixels(result: ImageResult): number[] {
  if (!result.ok) throw new Error(result.problems.join('\n'))
  return [...result.image.pixels]
}

function problems(result: ImageResult): string[] {
  if (result.ok) throw new Error('expected problems')
  return result.problems
}

/** CRC-32 of a PNG chunk's type and data, as the PNG format defines it. */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  return (crc ^ 0xffffffff) >>> 0
}

/** The PNG with a gAMA chunk (gamma 1/2.2) inserted after IHDR, which a color-managed decoder would apply. */
function withGamma(png: Uint8Array): Uint8Array {
  const body = new Uint8Array([0x67, 0x41, 0x4d, 0x41, 0, 0, 0xb1, 0x8f]) // "gAMA", 45455
  const chunk = new Uint8Array(12 + 4)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, 4)
  chunk.set(body, 4)
  view.setUint32(12, crc32(body))
  const ihdrEnd = 8 + 25 // signature, then IHDR: length 4 + type 4 + data 13 + crc 4
  return new Uint8Array([...png.slice(0, ihdrEnd), ...chunk, ...png.slice(ihdrEnd)])
}

test('an RGB image gives each pixel its exact color', () => {
  expect(pixels(decodeProvinceImage(rgb([0x3a, 0x7f, 0x21, 0x3a, 0x7f, 0x22], 2), FILE))).toEqual([
    0x3a7f21, 0x3a7f22,
  ])
})

test('an opaque RGBA image gives the same colors', () => {
  const png = encode({
    width: 2,
    height: 1,
    data: new Uint8Array([0x3a, 0x7f, 0x21, 255, 0x3a, 0x7f, 0x22, 255]),
    channels: 4,
    depth: 8,
  })
  expect(pixels(decodeProvinceImage(png, FILE))).toEqual([0x3a7f21, 0x3a7f22])
})

test('an indexed image gives its palette colors', () => {
  const png = encode({
    width: 3,
    height: 1,
    data: new Uint8Array([1, 0, 1]),
    channels: 1,
    depth: 8,
    palette: [
      [0x10, 0x20, 0x30],
      [0xaa, 0xbb, 0xcc],
    ],
  })
  expect(pixels(decodeProvinceImage(png, FILE))).toEqual([0xaabbcc, 0x102030, 0xaabbcc])
})

test('a gAMA chunk changes nothing', () => {
  const png = withGamma(rgb([0x3a, 0x7f, 0x21], 1))
  expect(pixels(decodeProvinceImage(png, FILE))).toEqual([0x3a7f21])
})

test('a half-transparent pixel is a problem with its coordinates', () => {
  const png = encode({
    width: 3,
    height: 1,
    data: new Uint8Array([1, 2, 3, 255, 1, 2, 3, 128, 1, 2, 3, 0]),
    channels: 4,
    depth: 8,
  })
  expect(problems(decodeProvinceImage(png, FILE))).toEqual([
    'map/provinces.png: pixel (1, 0): not fully opaque (alpha 128)',
    'map/provinces.png: and 1 more pixel not fully opaque',
  ])
})

test('16-bit images are refused', () => {
  const png = encode({
    width: 1,
    height: 1,
    data: new Uint16Array([1, 2, 3]),
    channels: 3,
    depth: 16,
  })
  expect(problems(decodeProvinceImage(png, FILE))).toEqual([
    'map/provinces.png: (file): save as 8-bit RGB (found 16-bit RGB)',
  ])
})

test('a grayscale image is refused', () => {
  const png = encode({ width: 1, height: 1, data: new Uint8Array([7]), channels: 1, depth: 8 })
  expect(problems(decodeProvinceImage(png, FILE))).toEqual([
    'map/provinces.png: (file): save as 8-bit RGB (found 8-bit grayscale)',
  ])
})

test('bytes that are not a PNG are a problem', () => {
  expect(problems(decodeProvinceImage(new Uint8Array([1, 2, 3]), FILE))).toEqual([
    'map/provinces.png: (file): not a PNG image',
  ])
})
