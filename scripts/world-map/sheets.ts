// The three sketch sheets and everything added to them by hand to make the trace: what to ignore, the
// borders the sketch draws as dashes, the impassable ranges, which area is what, and where each sheet sits
// in the world. Coordinates are pixels of the sheet's photo in docs/design/map-sketch/.
import type { Polyline, Rect } from './raster'

/** What an area of the sketch is. Each becomes one region (or sea, or wasteland) on the map. */
export interface Area {
  id: string
  /** The country that owns it at the start; null for sea, wasteland and land not yet assigned. */
  owner: string | null
  kind: 'land' | 'sea' | 'wasteland'
  /** The color it's drawn in on the review picture. */
  color: string
}

export const AREAS: readonly Area[] = [
  { id: 'sea', owner: null, kind: 'sea', color: '#7fa7d6' },
  { id: 'seirone', owner: 'seirone', kind: 'land', color: '#3b6fc4' },
  { id: 'dagoria', owner: 'dagoria', kind: 'land', color: '#c9a227' },
  { id: 'sarga', owner: 'sarga', kind: 'land', color: '#5aa0e0' },
  { id: 'white_mountain', owner: 'white_mountain', kind: 'land', color: '#e8e8f0' },
  { id: 'ipiron', owner: 'ipiron', kind: 'land', color: '#7d6bc2' },
  { id: 'aravell', owner: 'aidmir', kind: 'land', color: '#d9876a' },
  { id: 'aidmir', owner: 'aidmir', kind: 'land', color: '#c0504d' },
  { id: 'midland', owner: 'aidmir', kind: 'land', color: '#e0a070' },
  { id: 'aidmirian_eccitia', owner: 'aidmir', kind: 'land', color: '#b5655a' },
  { id: 'eccitia', owner: 'eccitia', kind: 'land', color: '#8a9a3a' },
  { id: 'desert_west', owner: 'aidmir', kind: 'land', color: '#e6c48a' },
  { id: 'desert_east', owner: 'muberk', kind: 'land', color: '#d8b46a' },
  { id: 'black_forest', owner: 'black_forest', kind: 'land', color: '#2f6b3a' },
  { id: 'black_forest_north', owner: 'black_forest', kind: 'land', color: '#4f8b4a' },
  { id: 'black_forest_road', owner: 'black_forest', kind: 'land', color: '#6fa060' },
  { id: 'leon', owner: 'leon', kind: 'land', color: '#e0c040' },
  { id: 'leon_hills', owner: 'leon', kind: 'land', color: '#ccb040' },
  { id: 'mercia', owner: 'mercia', kind: 'land', color: '#a050a0' },
  { id: 'muberk', owner: 'muberk', kind: 'land', color: '#4a9a8a' },
  { id: 'muberk_hills', owner: 'muberk', kind: 'land', color: '#3a8a7a' },
  { id: 'steppe', owner: 'steppe', kind: 'land', color: '#b0b070' },
  { id: 'north_kush', owner: null, kind: 'land', color: '#d070a0' },
  { id: 'white_kush', owner: null, kind: 'land', color: '#e0a0c0' },
  { id: 'central_kush', owner: null, kind: 'land', color: '#c05080' },
  { id: 'west_kush', owner: null, kind: 'land', color: '#a04070' },
  { id: 'southern_kush', owner: null, kind: 'land', color: '#e070b0' },
  { id: 'leon_colonies', owner: 'leon', kind: 'land', color: '#f0d050' },
  { id: 'jungle', owner: null, kind: 'land', color: '#3a7a3a' },
  { id: 'unknown_land', owner: null, kind: 'land', color: '#9a8a6a' },
  { id: 'eastern_isles', owner: 'leon', kind: 'land', color: '#e8c060' },
  // Hostile natives hold it; no explorer has landed there.
  { id: 'unknown_archipelago', owner: 'archipelago_natives', kind: 'land', color: '#b8a8d8' },
  { id: 'wasteland', owner: null, kind: 'wasteland', color: '#505050' },
]

/** A labelled point inside an area of a sheet. */
export type SheetSeed = readonly [area: string, x: number, y: number]

/** A polygon painted over a sheet's areas, for areas the sketch draws with symbols (ranges, the desert). */
export interface Paint {
  area: string
  polygon: Polyline
}

export interface Sheet {
  id: string
  photo: string
  /** Ink is darker than this. */
  threshold: number
  /** How far (pixels) to thicken ink before measuring strokes, so a line the pen skipped stays one stroke. */
  join: number
  /** Ink strokes shorter than this (pixels) are text, mountain and tree symbols, and are dropped. */
  minStroke: number
  /** Parts of the photo that aren't map: the spiral binding, drawings, compass arrows. */
  ignore: readonly Rect[]
  /** Borders the sketch draws as dashes, drawn in. */
  extraStrokes: readonly Polyline[]
  seeds: readonly SheetSeed[]
  paints: readonly Paint[]
  /** Where the sheet sits in the world: world = sheet × scale + offset. */
  place: { scale: number; x: number; y: number }
  /** The part of the sheet the world takes, in sheet pixels; later sheets win where they overlap. */
  clip: Rect
}

const PHOTOS = 'docs/design/map-sketch'
const COMMON = { threshold: 205, join: 2, minStroke: 150 } as const

const MAIN: Sheet = {
  ...COMMON,
  id: 'main',
  photo: `${PHOTOS}/1-main-continent.jpg`,
  ignore: [
    [1780, 120, 1990, 260], // the wagon
    [1990, 160, 2048, 250], // "To Kush land"
    [1170, 1245, 1470, 1425], // the ship
    [1040, 1380, 1090, 1446], // "To new world" arrow
  ],
  extraStrokes: [
    [
      [55, 548],
      [110, 545],
      [170, 530],
      [232, 505],
    ], // Sarga | Ipiron
    [
      [300, 210],
      [315, 255],
      [332, 302],
    ], // Sarga | Seirone
    [
      [700, 118],
      [720, 180],
      [742, 248],
    ], // Seirone | Dagoria
    [
      [852, 800],
      [872, 870],
      [900, 950],
      [928, 1000],
    ], // Aidmir | Midland
    [
      [1135, 588],
      [1142, 700],
      [1150, 765],
      [1200, 800],
      [1325, 885],
    ], // Midland | Great Desert
    [
      [112, 925],
      [102, 1060],
      [92, 1200],
      [70, 1285],
    ], // Eccitia | Aidmirian Eccitia
    [
      [255, 890],
      [258, 960],
      [262, 1040],
    ], // Aidmir | Aidmirian Eccitia
    [
      [1820, 330],
      [1900, 285],
      [2048, 300],
    ], // the row of peaks: Black Forest road | Steppe
    [
      [1560, 565],
      [1650, 600],
      [1760, 570],
    ], // Black Forest road | the desert's north edge
    // Leon | Muberk, along the ridge and down to the coast (the developer's red line, 2026-12-03).
    [
      [1149, 968],
      [1225, 950],
      [1261, 973],
      [1307, 1018],
      [1352, 1055],
      [1385, 1090],
    ],
    // The desert's southern mountains: the Great Desert | Muberk's river valley (developer, 2026-12-03).
    [
      [1325, 885],
      [1450, 880],
      [1560, 888],
      [1640, 895],
      [1720, 880],
    ],
    [
      [2015, 1312],
      [2048, 1312],
    ], // the coast east of Muberk's river mouth, at the sheet's edge
    [
      [1325, 885],
      [1280, 910],
      [1235, 950],
    ], // Aidmir | Muberk, from the desert's dashed line to Leon's border
  ],
  seeds: [
    ['sea', 100, 100],
    ['sea', 300, 100],
    ['sea', 620, 60],
    ['sea', 20, 700],
    ['sea', 150, 790],
    ['sea', 250, 700],
    ['sea', 430, 1100],
    ['sea', 600, 1250],
    ['sea', 850, 1200],
    ['sea', 300, 1300],
    ['sea', 550, 1430],
    ['sea', 900, 1430],
    ['sea', 1000, 1300],
    ['sea', 1500, 1200],
    ['sea', 1650, 1250],
    ['sea', 1900, 1400],
    ['seirone', 520, 270],
    ['seirone', 370, 270],
    ['seirone', 650, 230],
    ['dagoria', 800, 150],
    ['dagoria', 1000, 150],
    ['dagoria', 950, 60],
    ['sarga', 120, 400],
    ['sarga', 130, 470],
    ['sarga', 240, 300],
    ['white_mountain', 260, 430],
    ['white_mountain', 270, 520],
    ['ipiron', 130, 590],
    ['aravell', 650, 580],
    ['aravell', 500, 580],
    ['aravell', 450, 540],
    ['aidmir', 530, 860],
    ['aidmir', 600, 950],
    ['aidmir', 500, 1030],
    ['aidmir', 700, 1050],
    ['aidmir', 420, 800],
    ['aidmir', 650, 720],
    ['midland', 930, 700],
    ['midland', 950, 950],
    ['midland', 900, 850],
    ['midland', 1180, 930],
    ['midland', 1180, 860],
    ['midland', 1070, 700],
    ['midland', 1070, 600],
    ['aidmirian_eccitia', 140, 960],
    ['aidmirian_eccitia', 170, 1050],
    ['aidmirian_eccitia', 200, 1150],
    ['aidmirian_eccitia', 180, 1250],
    ['eccitia', 60, 1100],
    ['eccitia', 50, 1300],
    ['desert_west', 1180, 700],
    ['desert_west', 1180, 620],
    ['desert_east', 1700, 700],
    ['black_forest', 900, 450],
    ['black_forest', 1300, 480],
    ['black_forest', 1550, 520],
    ['black_forest_north', 950, 260],
    ['black_forest_north', 1300, 300],
    ['black_forest_north', 1350, 150],
    ['black_forest_road', 1700, 100],
    ['black_forest_road', 1600, 400],
    ['black_forest_road', 2000, 120],
    ['leon', 1100, 1150],
    ['leon', 1200, 1080],
    ['leon_hills', 1200, 1010],
    ['mercia', 500, 1340],
    ['mercia', 460, 1400],
    ['mercia', 560, 1320],
    ['mercia', 580, 1385],
    ['mercia', 450, 1320],
    ['muberk', 1950, 900],
    ['muberk', 1450, 920],
    ['muberk', 1450, 1010],
    ['muberk', 1560, 1000],
    ['muberk', 2030, 1200],
    ['muberk', 1800, 1100],
    ['muberk', 1950, 1150],
    ['muberk', 1800, 1230],
    ['steppe', 1990, 450],
    ['steppe', 1910, 520],
  ],
  paints: [
    {
      // The range between the Black Forest and Aravell: crossed only at the Gate of Seiranii (575, 440).
      area: 'wasteland',
      polygon: [
        [605, 300],
        [720, 268],
        [790, 300],
        [820, 420],
        [820, 560],
        [700, 545],
        [605, 480],
      ],
    },
    {
      // The heart of the Great Desert.
      area: 'wasteland',
      polygon: [
        [1250, 640],
        [1500, 630],
        [1680, 700],
        [1650, 860],
        [1400, 880],
        [1250, 820],
      ],
    },
    {
      // The hills east of the Great Desert, between it and the Steppe and Muberk: crossable, Muberk's.
      area: 'muberk_hills',
      polygon: [
        [1760, 330],
        [1860, 330],
        [1870, 600],
        [1860, 800],
        [1840, 1000],
        [1760, 1010],
        [1720, 850],
        [1740, 600],
      ],
    },
    {
      // Mercia's two small islands, drawn too thin for their outlines to be picked up.
      area: 'mercia',
      polygon: [
        [605, 1255],
        [660, 1243],
        [682, 1272],
        [652, 1302],
        [610, 1292],
      ],
    },
    {
      area: 'mercia',
      polygon: [
        [345, 1345],
        [400, 1338],
        [422, 1378],
        [400, 1420],
        [350, 1412],
      ],
    },
  ],
  place: { scale: 1, x: 0, y: 0 },
  clip: [0, 0, 2048, 1446],
}

// The Kush sheet joins the main sheet along Muberk's river, scaled so the river's length matches.
const KUSH: Sheet = {
  ...COMMON,
  id: 'kush',
  photo: `${PHOTOS}/2-kush-lands.jpg`,
  ignore: [
    [0, 0, 70, 1470],
    [150, 170, 390, 270], // "To Black Forest" arrow
  ],
  extraStrokes: [
    [
      [680, 775],
      [740, 765],
      [800, 755],
    ], // North | Central Kush
    [
      [750, 1083],
      [815, 1075],
      [885, 1065],
    ], // Central | Southern Kush
    [
      [455, 985],
      [448, 1050],
      [440, 1110],
    ], // Muberk | West Kush
    [
      [140, 865],
      [260, 860],
      [380, 850],
    ], // Steppe | Muberk
  ],
  seeds: [
    ['sea', 1200, 1000],
    ['sea', 1500, 300],
    ['sea', 300, 1330],
    ['sea', 700, 1380],
    ['sea', 1000, 900],
    ['sea', 1050, 750],
    ['sea', 1100, 1130],
    ['sea', 1010, 1220],
    ['sea', 900, 1430],
    ['sea', 1010, 1430],
    ['sea', 1200, 1430],
    ['sea', 1300, 700],
    ['sea', 1400, 1380],
    ['sea', 400, 1280],
    ['sea', 100, 1330],
    ['black_forest_road', 300, 150],
    ['black_forest_road', 700, 260],
    ['steppe', 300, 630],
    ['steppe', 450, 730],
    ['muberk', 230, 1010],
    ['muberk', 380, 980],
    ['muberk', 150, 1130],
    ['north_kush', 760, 570],
    ['north_kush', 700, 700],
    ['white_kush', 1000, 440],
    ['white_kush', 1200, 500],
    ['white_kush', 1100, 545],
    ['white_kush', 900, 630],
    ['white_kush', 860, 740],
    ['central_kush', 780, 910],
    ['west_kush', 600, 1080],
    ['west_kush', 700, 1180],
    ['southern_kush', 850, 1230],
    ['southern_kush', 935, 1320],
  ],
  paints: [
    {
      // The island off Southern Kush.
      area: 'southern_kush',
      polygon: [
        [1042, 1290],
        [1100, 1272],
        [1150, 1290],
        [1160, 1350],
        [1110, 1392],
        [1060, 1375],
      ],
    },
    {
      // The Roof of Globe.
      area: 'wasteland',
      polygon: [
        [760, 200],
        [1180, 215],
        [1200, 305],
        [1000, 345],
        [890, 405],
        [770, 410],
      ],
    },
    {
      // The range between the Steppe and the Kush lands, crossed only at Pilgrim's Valley (705, 395).
      area: 'wasteland',
      polygon: [
        [160, 310],
        [420, 350],
        [560, 395],
        [650, 415],
        [690, 495],
        [670, 730],
        [620, 860],
        [570, 980],
        [470, 980],
        [500, 830],
        [540, 630],
        [520, 475],
        [420, 425],
        [160, 365],
      ],
    },
  ],
  place: { scale: 1.3, x: 1678, y: -268 },
  clip: [225, 206, 1450, 1470],
}

// The New World lies south across the ocean, at the scale it's drawn.
const NEW_WORLD: Sheet = {
  ...COMMON,
  id: 'new-world',
  photo: `${PHOTOS}/3-new-world.jpg`,
  ignore: [
    [0, 0, 70, 1428],
    [200, 20, 400, 160], // "To Mercia" arrow
    [1350, 10, 1530, 110], // "To Leon" arrow
  ],
  extraStrokes: [
    [
      [1445, 668],
      [1540, 740],
      [1630, 800],
    ], // colonies | unknown land
    [
      [1680, 828],
      [1740, 838],
      [1900, 840],
      [1915, 780],
      [1922, 755],
    ], // colonies | jungle, carried on to the coast
    [
      [2025, 764],
      [2048, 764],
    ], // the coast carried on to the sheet's edge, level with the east sheet's
    [
      [1555, 1030],
      [1530, 1230],
      [1510, 1428],
    ], // jungle | unknown land, carried on to the edge
  ],
  seeds: [
    ['sea', 800, 280],
    ['sea', 1800, 380],
    ['sea', 300, 870],
    ['sea', 200, 480],
    ['sea', 120, 130],
    ['sea', 2030, 680],
    ['sea', 300, 1280],
    ['leon', 1310, 235],
    ['leon_colonies', 1170, 540],
    ['leon_colonies', 820, 730],
    ['leon_colonies', 650, 970],
    ['leon_colonies', 1570, 670],
    ['leon_colonies', 1860, 810],
    ['jungle', 1720, 970],
    ['jungle', 1980, 850],
    ['jungle', 2030, 950],
    ['unknown_land', 1120, 970],
    ['unknown_land', 820, 1270],
  ],
  paints: [
    {
      // The Eye of Duchess, a small island on the way from Mercia: too small for its outline to be picked up.
      area: 'mercia',
      polygon: [
        [152, 258],
        [165, 254],
        [178, 260],
        [180, 274],
        [171, 285],
        [156, 284],
        [150, 272],
      ],
    },
    {
      // The range behind Leon's colonies, reaching the coast at its south-west end.
      area: 'wasteland',
      polygon: [
        [578, 1080],
        [610, 1050],
        [670, 970],
        [800, 790],
        [900, 670],
        [1020, 610],
        [1220, 585],
        [1470, 605],
        [1470, 670],
        [1220, 660],
        [1030, 675],
        [920, 750],
        [840, 870],
        [700, 1060],
        [630, 1100],
      ],
    },
  ],
  place: { scale: 1, x: 0, y: 1320 },
  clip: [70, 100, 2048, 1428],
}

// The east coast of the New World, joined to the New World sheet where the coast leaves its right edge.
const NEW_WORLD_EAST: Sheet = {
  ...COMMON,
  id: 'new-world-east',
  photo: `${PHOTOS}/4-new-world-east.jpg`,
  ignore: [
    [0, 0, 40, 1439],
    [1380, 40, 1840, 250], // "New World East" and "To Kush land"
    [40, 685, 88, 725], // the coast's west end, redrawn below to meet the New World sheet's
  ],
  extraStrokes: [
    [
      [0, 694],
      [40, 694],
      [65, 698],
      [92, 703],
    ], // the coast carried on to the sheet's edge, level with the New World sheet's
    [
      [515, 1375],
      [512, 1439],
    ], // the colony's coast carried on to the bottom edge
    [
      [395, 855],
      [430, 880],
      [452, 885],
    ], // the north end of the colony
  ],
  seeds: [
    ['sea', 900, 300],
    ['sea', 700, 650],
    ['sea', 1200, 1100],
    ['sea', 900, 1300],
    ['sea', 1800, 500],
    ['sea', 1300, 750],
    ['sea', 1900, 1300],
    ['sea', 100, 400],
    ['sea', 60, 620],
    ['sea', 700, 1400],
    ['sea', 600, 1300],
    ['jungle', 150, 780],
    ['jungle', 250, 680],
    ['jungle', 210, 560],
    ['unknown_land', 170, 1130],
    ['unknown_land', 300, 1350],
    ['leon_colonies', 490, 950],
    ['leon_colonies', 525, 1100],
    ['leon_colonies', 525, 1290],
    ['eastern_isles', 780, 905],
  ],
  paints: [
    {
      // The small island off the colony, drawn too thin for its outline to be picked up.
      area: 'eastern_isles',
      polygon: [
        [676, 1052],
        [690, 1040],
        [715, 1042],
        [735, 1056],
        [725, 1072],
        [695, 1075],
        [678, 1066],
      ],
    },
    {
      // The range behind Leon's colony on the east coast.
      area: 'wasteland',
      polygon: [
        [300, 780],
        [345, 775],
        [415, 860],
        [460, 950],
        [490, 1040],
        [500, 1200],
        [500, 1370],
        [450, 1375],
        [440, 1200],
        [420, 1050],
        [370, 930],
        [300, 830],
      ],
    },
    {
      area: 'unknown_archipelago',
      polygon: [
        [1501, 715],
        [1498, 721],
        [1492, 723],
        [1486, 721],
        [1483, 715],
        [1486, 709],
        [1492, 707],
        [1498, 709],
      ],
    },
    {
      area: 'unknown_archipelago',
      polygon: [
        [1582, 760],
        [1577, 773],
        [1564, 779],
        [1551, 773],
        [1546, 760],
        [1551, 747],
        [1564, 741],
        [1577, 747],
      ],
    },
    {
      area: 'unknown_archipelago',
      polygon: [
        [1564, 810],
        [1562, 816],
        [1556, 818],
        [1550, 816],
        [1548, 810],
        [1550, 804],
        [1556, 802],
        [1562, 804],
      ],
    },
    {
      area: 'unknown_archipelago',
      polygon: [
        [1646, 815],
        [1639, 830],
        [1622, 836],
        [1605, 830],
        [1598, 815],
        [1605, 800],
        [1622, 794],
        [1639, 800],
      ],
    },
    {
      area: 'unknown_archipelago',
      polygon: [
        [1582, 878],
        [1570, 899],
        [1540, 907],
        [1510, 899],
        [1498, 878],
        [1510, 857],
        [1540, 849],
        [1570, 857],
      ],
    },
    {
      area: 'unknown_archipelago',
      polygon: [
        [1720, 875],
        [1709, 900],
        [1682, 911],
        [1655, 900],
        [1644, 875],
        [1655, 850],
        [1682, 839],
        [1709, 850],
      ],
    },
  ],
  place: { scale: 1, x: 1973, y: 1390 },
  // The bottom is trimmed to the New World sheet's, where the frozen south is cut off.
  clip: [40, 260, 1800, 1358],
}

export const SHEETS: readonly Sheet[] = [MAIN, KUSH, NEW_WORLD, NEW_WORLD_EAST]
