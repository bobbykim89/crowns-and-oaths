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

/** Screen pixels below a province's center that miss the army counter standing on it. */
const BELOW_COUNTER = 24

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
 * clicks just below the map's center: the capital's army counter sits on the center itself.
 */
export async function selectCapital(page: Page): Promise<void> {
  for (let i = 0; i < 40 && (await readCamera(page)).zoom < MAX_ZOOM; i++) {
    await page.keyboard.press('PageUp')
  }
  await page.keyboard.press('Home')
  const box = await mapViewBox(page)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + BELOW_COUNTER)
  await expect(page.getByTestId('province-panel').locator('h2')).toHaveText(capitalName)
}

export const mapSize = { width: mapFile.width, height: mapFile.height }
