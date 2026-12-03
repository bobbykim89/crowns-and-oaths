import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { parse } from 'yaml'
import { MAX_ZOOM } from '../../src/input/tuning'
import { mapViewBox, readCamera } from './launch-app'

const pack = (path: string) =>
  readFileSync(new URL(`../../content/base/${path}`, import.meta.url), 'utf8')
/** The province image's size, from its PNG header: width and height are the IHDR chunk's first 8 bytes. */
const png = readFileSync(new URL('../../content/base/map/provinces.png', import.meta.url))
const mapFile = { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }
const scenario = JSON.parse(pack('scenarios/149/scenario.json')) as {
  defaultCountry: string
  capitals: Record<string, string>
}
const names = {
  ...(parse(pack('localization/en/provinces.yaml')) as {
    province: Record<string, { name: string }>
  }),
  ...(parse(pack('localization/en/regions.yaml')) as { region: Record<string, { name: string }> }),
  ...(parse(pack('localization/en/countries.yaml')) as {
    country: Record<string, { name: string }>
  }),
}
const provinceList = JSON.parse(pack('map/provinces.json')) as {
  provinces: { id: string; region: string | null }[]
}

/** The default country's capital, which Home centers on. */
const capitalKey = scenario.capitals[scenario.defaultCountry]!
export const capitalName = names.province[capitalKey]!.name

/** The name of the default country, which owns the capital. */
export const capitalOwnerName = names.country[scenario.defaultCountry]!.name

/** The name of the capital's region. */
export const capitalRegionName =
  names.region[provinceList.provinces.find((p) => p.id === capitalKey)!.region!]!.name

/**
 * Zooms all the way in, so Home can center exactly on the capital even near the map's edge, presses Home and
 * clicks the map's center.
 */
export async function selectCapital(page: Page): Promise<void> {
  for (let i = 0; i < 40 && (await readCamera(page)).zoom < MAX_ZOOM; i++) {
    await page.keyboard.press('PageUp')
  }
  await page.keyboard.press('Home')
  const box = await mapViewBox(page)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByTestId('province-panel').locator('h2')).toHaveText(capitalName)
}

/**
 * A window point inside the map view but outside the map rectangle. Fully zoomed out, the map fills one
 * axis of the view and leaves empty space on the other.
 */
export async function emptyMapSpot(page: Page): Promise<{ x: number; y: number }> {
  const box = await mapViewBox(page)
  const c = await readCamera(page)
  const gapX = box.width / 2 - c.centerX * c.zoom // empty space on each side of the map, in pixels
  const gapY = box.height / 2 - c.centerY * c.zoom // empty space above and below the map
  // Right of or below the map: the province panel covers the left side and the side panel isn't open.
  if (gapX >= 4) return { x: box.x + box.width - gapX / 2, y: box.y + box.height / 2 }
  if (gapY >= 4) return { x: box.x + box.width / 2, y: box.y + box.height - gapY / 2 }
  throw new Error(`The map fills the view (gaps ${gapX} x ${gapY}); nowhere to click outside it`)
}

export const mapSize = { width: mapFile.width, height: mapFile.height }
