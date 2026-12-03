// The three sketch sheets and everything added to them by hand to make the trace: what to ignore, the
// borders the sketch draws as dashes, the impassable ranges, which area is what, and where each sheet sits
// in the world. Coordinates are pixels of the sheet's photo in docs/design/map-sketch/.
import type { Polyline, Rect } from './raster'

/** What an area of the sketch is. Each becomes one region (or sea, or wasteland) on the map. */
export interface Area {
  id: string
  /** The country that owns it at the start; null for sea, wasteland and unowned native land. */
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
  /** Areas smaller than this (pixels) are gaps between symbols, not land or sea. */
  minArea: number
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
const COMMON = { threshold: 205, join: 2, minStroke: 150, minArea: 3000 } as const

export const SHEETS: readonly Sheet[] = [
  {
    ...COMMON,
    id: 'main',
    photo: `${PHOTOS}/1-main-continent.jpg`,
    ignore: [
      [0, 0, 70, 1478],
      [1650, 140, 1880, 270], // the wagon
      [1880, 250, 2048, 290], // "To Kush land" arrow
      [1070, 1250, 1310, 1430], // the ship
      [960, 1390, 1000, 1478], // "To new world" arrow
    ],
    extraStrokes: [
      [
        [55, 540],
        [120, 545],
        [200, 505],
      ], // Sarga | Ipiron
      [
        [650, 100],
        [670, 150],
        [690, 195],
      ], // Seirone | Dagoria
      [
        [790, 790],
        [800, 880],
        [830, 960],
        [850, 1005],
      ], // Aidmir | Midland
      [
        [1060, 590],
        [1060, 770],
        [1100, 820],
        [1190, 905],
      ], // Midland | Great Desert
      [
        [1885, 795],
        [1960, 850],
        [2048, 905],
      ], // Steppe | Muberk
      [
        [100, 950],
        [92, 1110],
        [72, 1320],
      ], // Eccitia | Aidmirian Eccitia
      [
        [238, 880],
        [245, 960],
        [250, 1035],
      ], // Aidmir | Aidmirian Eccitia
      [
        [1690, 340],
        [1800, 300],
        [1990, 350],
        [2048, 365],
      ], // the row of peaks: Black Forest road | Steppe
      [
        [1400, 600],
        [1600, 610],
        [1690, 560],
        [1690, 340],
      ], // Black Forest road | desert and hills
    ],
    seeds: [
      ['sea', 120, 140],
      ['sea', 450, 60],
      ['sea', 530, 140],
      ['sea', 30, 470],
      ['sea', 30, 580],
      ['sea', 560, 30],
      ['sea', 30, 300],
      ['sea', 120, 700],
      ['sea', 220, 800],
      ['sea', 30, 860],
      ['sea', 850, 1100],
      ['sea', 500, 1250],
      ['sea', 650, 1300],
      ['sea', 350, 1440],
      ['sea', 750, 1450],
      ['sea', 1150, 1450],
      ['sea', 1300, 1200],
      ['sea', 1700, 1420],
      ['sea', 2030, 1420],
      ['sea', 300, 1240],
      ['sea', 850, 1250],
      ['sea', 600, 1420],
      ['sea', 1400, 1260],
      ['sea', 1900, 1420],
      ['sea', 30, 1420],
      ['seirone', 470, 260],
      ['dagoria', 800, 120],
      ['dagoria', 600, 230],
      ['sarga', 140, 430],
      ['white_mountain', 260, 470],
      ['white_mountain', 300, 350],
      ['ipiron', 150, 590],
      ['aravell', 470, 590],
      ['aravell', 620, 610],
      ['aravell', 600, 700],
      ['aidmir', 550, 850],
      ['aidmir', 450, 1060],
      ['aidmir', 680, 1060],
      ['aidmir', 330, 800],
      ['midland', 880, 700],
      ['midland', 950, 900],
      ['aidmirian_eccitia', 170, 960],
      ['aidmirian_eccitia', 160, 1150],
      ['eccitia', 60, 1050],
      ['desert_west', 1010, 700],
      ['desert_east', 1500, 900],
      ['desert_east', 1550, 650],
      ['black_forest', 960, 420],
      ['black_forest', 1250, 480],
      ['black_forest', 1500, 560],
      ['black_forest_north', 1000, 260],
      ['black_forest_north', 1250, 120],
      ['black_forest_north', 1200, 300],
      ['black_forest_road', 1700, 80],
      ['black_forest_road', 1500, 300],
      ['leon', 1050, 1150],
      ['leon', 960, 1080],
      ['leon_hills', 1300, 1020],
      ['mercia', 460, 1350],
      ['muberk', 1650, 1150],
      ['muberk', 1750, 1050],
      ['muberk', 1950, 1100],
      ['steppe', 1950, 600],
      ['steppe', 1850, 450],
      ['steppe', 1900, 750],
      ['black_forest_road', 1550, 450],
    ],
    paints: [
      {
        // The range between the Black Forest and Aravell: crossed only at the Gate of Seiranii (545, 440).
        area: 'wasteland',
        polygon: [
          [585, 300],
          [700, 265],
          [800, 320],
          [870, 430],
          [880, 560],
          [800, 560],
          [660, 545],
          [585, 470],
        ],
      },
      {
        // The hills east of the Great Desert, between it and the Steppe and Muberk: crossable, Muberk's.
        area: 'muberk_hills',
        polygon: [
          [1640, 620],
          [1690, 560],
          [1760, 600],
          [1770, 800],
          [1740, 960],
          [1680, 1010],
          [1600, 1000],
          [1580, 900],
          [1620, 760],
        ],
      },
      {
        // Mercia's small eastern island, drawn too thin for its outline to be picked up.
        area: 'mercia',
        polygon: [
          [553, 1265],
          [575, 1252],
          [605, 1256],
          [622, 1275],
          [612, 1297],
          [580, 1302],
          [556, 1288],
        ],
      },
      {
        // The heart of the Great Desert.
        area: 'wasteland',
        polygon: [
          [1150, 640],
          [1450, 620],
          [1570, 700],
          [1540, 830],
          [1300, 860],
          [1130, 800],
        ],
      },
    ],
    place: { scale: 1, x: 0, y: 0 },
    clip: [0, 0, 2048, 1478],
  },
  {
    ...COMMON,
    id: 'kush',
    photo: `${PHOTOS}/2-kush-lands.jpg`,
    ignore: [
      [0, 0, 70, 1417],
      [150, 160, 380, 260], // "To Black Forest" arrow
    ],
    extraStrokes: [
      [
        [680, 745],
        [740, 735],
        [800, 720],
      ], // North | Central Kush
      [
        [750, 1050],
        [815, 1043],
        [885, 1035],
      ], // Central | Southern Kush
      [
        [455, 955],
        [448, 1020],
        [440, 1080],
      ], // Muberk | West Kush
      [
        [140, 830],
        [260, 820],
        [380, 800],
      ], // Steppe | Muberk
      [
        [540, 1090],
        [590, 1140],
        [630, 1190],
      ], // a gap in West Kush's south coast
    ],
    seeds: [
      ['sea', 1200, 1000],
      ['sea', 1500, 300],
      ['sea', 300, 1300],
      ['sea', 700, 1350],
      ['sea', 1000, 900],
      ['sea', 1050, 720],
      ['sea', 1100, 1100],
      ['sea', 1020, 1180],
      ['sea', 900, 1400],
      ['sea', 1010, 1400],
      ['sea', 1200, 1400],
      ['sea', 1300, 700],
      ['sea', 1400, 1350],
      ['sea', 400, 1250],
      ['sea', 100, 1300],
      ['black_forest_road', 300, 150],
      ['black_forest_road', 700, 250],
      ['steppe', 300, 600],
      ['steppe', 450, 700],
      ['muberk', 230, 980],
      ['muberk', 380, 950],
      ['muberk', 150, 1100],
      ['north_kush', 760, 550],
      ['north_kush', 700, 680],
      ['white_kush', 1000, 420],
      ['white_kush', 1200, 480],
      ['white_kush', 1100, 520],
      ['white_kush', 900, 600],
      ['white_kush', 860, 710],
      ['central_kush', 780, 880],
      ['west_kush', 600, 1050],
      ['west_kush', 700, 1150],
      ['southern_kush', 850, 1200],
      ['southern_kush', 935, 1290],
    ],
    paints: [
      {
        // The island off Southern Kush, drawn too thin for its outline to be picked up.
        area: 'southern_kush',
        polygon: [
          [1055, 1255],
          [1110, 1243],
          [1160, 1255],
          [1172, 1320],
          [1120, 1368],
          [1065, 1345],
        ],
      },
      {
        // The Roof of Globe.
        area: 'wasteland',
        polygon: [
          [760, 190],
          [1180, 200],
          [1200, 290],
          [1000, 330],
          [890, 385],
          [770, 390],
        ],
      },
      {
        // The range between the Steppe and the Kush lands, crossed only at Pilgrim's Valley (700, 370).
        area: 'wasteland',
        polygon: [
          [160, 290],
          [420, 330],
          [560, 370],
          [650, 390],
          [690, 470],
          [670, 700],
          [620, 830],
          [570, 950],
          [470, 950],
          [500, 800],
          [540, 600],
          [520, 450],
          [420, 400],
          [160, 340],
        ],
      },
    ],
    place: { scale: 1.25, x: 1540, y: -237 },
    clip: [280, 190, 1450, 1417],
  },
  {
    ...COMMON,
    id: 'new-world',
    photo: `${PHOTOS}/3-new-world.jpg`,
    ignore: [
      [0, 0, 70, 1499],
      [200, 30, 400, 170], // "To Mercia" arrow
      [1330, 20, 1500, 120], // "To Leon" arrow
    ],
    extraStrokes: [
      [
        [1420, 700],
        [1520, 770],
        [1610, 830],
      ], // colonies | unknown land
      [
        [1660, 860],
        [1720, 870],
        [1890, 872],
        [1905, 810],
      ], // colonies | jungle
      [
        [1525, 1090],
        [1500, 1300],
        [1480, 1499],
      ], // jungle | unknown land, carried on to the edge
    ],
    seeds: [
      ['sea', 800, 300],
      ['sea', 1800, 400],
      ['sea', 300, 900],
      ['sea', 200, 500],
      ['sea', 120, 150],
      ['sea', 2030, 700],
      ['sea', 300, 1300],
      ['leon', 1290, 250],
      ['leon_colonies', 1150, 570],
      ['leon_colonies', 800, 760],
      ['leon_colonies', 630, 1000],
      ['leon_colonies', 1550, 700],
      ['leon_colonies', 1850, 840],
      ['jungle', 1700, 1000],
      ['unknown_land', 1100, 1000],
      ['unknown_land', 800, 1300],
    ],
    paints: [
      {
        // The Eye of Duchess, a small island on the way from Mercia: too small for its outline to be picked up.
        area: 'mercia',
        polygon: [
          [147, 282],
          [160, 278],
          [173, 284],
          [175, 298],
          [166, 309],
          [151, 308],
          [145, 296],
        ],
      },
      {
        // The range behind Leon's colonies, reaching the coast at its south-west end.
        area: 'wasteland',
        polygon: [
          [548, 1160],
          [580, 1130],
          [640, 1040],
          [780, 850],
          [880, 700],
          [1000, 640],
          [1200, 610],
          [1450, 630],
          [1450, 700],
          [1200, 690],
          [1010, 705],
          [900, 780],
          [820, 900],
          [680, 1090],
          [610, 1150],
        ],
      },
    ],
    place: { scale: 1, x: 0, y: 1350 },
    clip: [70, 100, 2048, 1499],
  },
]
