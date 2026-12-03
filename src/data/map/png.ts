import { decode } from 'fast-png'

// Reads the province image. Each province is one exact color, so nothing may change a pixel on the way in:
// fast-png ignores color-management chunks (gAMA, iCCP, sRGB) and never premultiplies alpha.

export interface ProvinceImage {
  width: number
  height: number
  /** 0xRRGGBB per pixel, row by row. */
  pixels: Uint32Array
}

export type ImageResult = { ok: true; image: ProvinceImage } | { ok: false; problems: string[] }

const KIND: Record<number, string> = {
  1: 'grayscale',
  2: 'grayscale with alpha',
  3: 'RGB',
  4: 'RGBA',
}

/** Decodes 8-bit RGB, fully opaque 8-bit RGBA, or 8-bit indexed PNG bytes into exact pixel colors. */
export function decodeProvinceImage(bytes: Uint8Array, file: string): ImageResult {
  let png: ReturnType<typeof decode>
  try {
    png = decode(bytes)
  } catch {
    return { ok: false, problems: [`${file}: (file): not a PNG image`] }
  }
  const { width, height, channels, depth, data, palette } = png
  const indexed = channels === 1 && palette !== undefined
  if (depth !== 8 || !(indexed || channels === 3 || channels === 4)) {
    const kind = indexed ? 'indexed' : (KIND[channels] ?? `${channels}-channel`)
    return {
      ok: false,
      problems: [`${file}: (file): save as 8-bit RGB (found ${depth}-bit ${kind})`],
    }
  }

  const pixels = new Uint32Array(width * height)
  let translucent = 0
  let first = ''
  for (let i = 0; i < pixels.length; i++) {
    let r: number, g: number, b: number
    let alpha = 255
    if (indexed) {
      const entry = palette[data[i]!]
      if (!entry)
        return {
          ok: false,
          problems: [`${file}: (file): a pixel uses a color missing from the palette`],
        }
      ;[r, g, b] = entry as [number, number, number]
      alpha = entry[3] ?? 255
    } else {
      const at = i * channels
      r = data[at]!
      g = data[at + 1]!
      b = data[at + 2]!
      if (channels === 4) alpha = data[at + 3]!
    }
    if (alpha !== 255) {
      if (translucent === 0) {
        first = `${file}: pixel (${i % width}, ${Math.floor(i / width)}): not fully opaque (alpha ${alpha})`
      }
      translucent++
    }
    pixels[i] = (r << 16) | (g << 8) | b
  }
  if (translucent > 0) {
    const more = translucent - 1
    const problems = [first]
    if (more > 0)
      problems.push(`${file}: and ${more} more pixel${more === 1 ? '' : 's'} not fully opaque`)
    return { ok: false, problems }
  }
  return { ok: true, image: { width, height, pixels } }
}
