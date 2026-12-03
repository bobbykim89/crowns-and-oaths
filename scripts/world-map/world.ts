// The seed file for dividing the traced world into provinces: what each area becomes, where the named places
// are, and the names, zones and colors. Coordinates are world pixels of the composed trace
// (docs/design/map-sketch/trace-areas.png). Throwaway, like the rest of scripts/world-map/: once the
// developer approves the map, the pack files are the source and this folder is deleted.

export type Pt = readonly [number, number]

export interface CountryDef {
  id: string
  name: string
  color: string
  playable: boolean
  /** The name of the pin that is its capital. */
  capital: string
}

export interface RegionDef {
  id: string
  name: string
}

export interface AreaPlan {
  /** The trace area (`AREAS` id). */
  area: string
  /** How many provinces it becomes. */
  count: number
  region: string
  /** The owner of its provinces; ignored for the Kush areas, whose kingdoms own them. */
  owner: string | null
  /** The terrain a province gets when no zone covers enough of it. */
  terrain: string
  climate?: 'cold' | 'tropical'
  /** Names for the provinces that no pin names, used in reading order. */
  names: readonly string[]
}

/** A named place: the province grown from this point takes the name. */
export interface Pin {
  name: string
  at: Pt
}

export interface Kingdom {
  country: string
  region: string
  /** The pin that is its capital. */
  capital: string
}

export interface Zone {
  terrain: 'mountains' | 'forest'
  polygon: readonly Pt[]
}

export const COUNTRIES: readonly CountryDef[] = [
  { id: 'seirone', name: 'Seirone', color: '#3b6fc4', playable: true, capital: 'Seirone' },
  { id: 'aidmir', name: 'Aidmir', color: '#b8342f', playable: true, capital: 'Aidmir' },
  { id: 'leon', name: 'Leon', color: '#e0b830', playable: true, capital: 'Leon' },
  { id: 'mercia', name: 'Mercia', color: '#8e44ad', playable: true, capital: 'Mercia' },
  { id: 'muberk', name: 'Muberk', color: '#2a9d8f', playable: true, capital: 'Bolganiye' },
  { id: 'tavrakand', name: 'Tavrakand', color: '#d4813a', playable: true, capital: 'Tavrakand' },
  { id: 'himesh', name: 'Himesh', color: '#b03a6e', playable: true, capital: 'Himeshpur' },
  { id: 'shvetapur', name: 'Shvetapur', color: '#f2c4d8', playable: true, capital: 'Shvetapur' },
  { id: 'ambaral', name: 'Ambaral', color: '#c77dff', playable: true, capital: 'Ambaral' },
  { id: 'kanthira', name: 'Kanthira', color: '#e85d75', playable: true, capital: 'Kanthira' },
  { id: 'madhyavar', name: 'Madhyavar', color: '#f4a259', playable: true, capital: 'Madhyavar' },
  { id: 'rajavanti', name: 'Rajavanti', color: '#5d9b9b', playable: true, capital: 'Rajavanti' },
  { id: 'devakshi', name: 'Devakshi', color: '#c9a0dc', playable: true, capital: 'Devakshi' },
  { id: 'paschimar', name: 'Paschimar', color: '#bc6c25', playable: true, capital: 'Paschimar' },
  { id: 'gorvana', name: 'Gorvana', color: '#d65db1', playable: true, capital: 'Gorvana' },
  { id: 'dakshavan', name: 'Dakshavan', color: '#ff7f51', playable: true, capital: 'Dakshavan' },
  { id: 'taluvar', name: 'Taluvar', color: '#9e2a2b', playable: true, capital: 'Taluvar' },
  { id: 'dagoria', name: 'Dagoria', color: '#a0522d', playable: false, capital: 'Dagor' },
  {
    id: 'white_mountain',
    name: 'Order of the White Mountain',
    color: '#e8e8f0',
    playable: false,
    capital: 'White Mountain',
  },
  { id: 'ipiron', name: 'Ipiron', color: '#7d6bc2', playable: false, capital: 'Ipiron' },
  { id: 'sarga', name: 'Sarga', color: '#5aa0e0', playable: false, capital: 'Sarga' },
  {
    id: 'black_forest',
    name: 'Black Forest Tribes',
    color: '#2f6b3a',
    playable: false,
    capital: 'Wodanhall',
  },
  { id: 'eccitia', name: 'Eccitia', color: '#8a9a3a', playable: false, capital: 'Eccitum' },
  { id: 'steppe', name: 'Steppe People', color: '#b0b070', playable: false, capital: 'Ordu Khan' },
  {
    id: 'archipelago_natives',
    name: 'Archipelago Natives',
    color: '#6b4f8a',
    playable: false,
    capital: 'Tolavu',
  },
]

export const KINGDOMS: readonly Kingdom[] = [
  { country: 'tavrakand', region: 'north_kush', capital: 'Tavrakand' },
  { country: 'himesh', region: 'north_kush', capital: 'Himeshpur' },
  { country: 'shvetapur', region: 'white_kush', capital: 'Shvetapur' },
  { country: 'ambaral', region: 'white_kush', capital: 'Ambaral' },
  { country: 'kanthira', region: 'white_kush', capital: 'Kanthira' },
  { country: 'madhyavar', region: 'central_kush', capital: 'Madhyavar' },
  { country: 'rajavanti', region: 'central_kush', capital: 'Rajavanti' },
  { country: 'devakshi', region: 'central_kush', capital: 'Devakshi' },
  { country: 'paschimar', region: 'west_kush', capital: 'Paschimar' },
  { country: 'gorvana', region: 'west_kush', capital: 'Gorvana' },
  { country: 'dakshavan', region: 'southern_kush', capital: 'Dakshavan' },
  { country: 'taluvar', region: 'southern_kush', capital: 'Taluvar' },
]

export const KUSH_AREAS = new Set([
  'north_kush',
  'white_kush',
  'central_kush',
  'west_kush',
  'southern_kush',
])

export const REGIONS: readonly RegionDef[] = [
  { id: 'seirone', name: 'Seirone' },
  { id: 'dagoria', name: 'Dagoria' },
  { id: 'sarga', name: 'Sarga' },
  { id: 'white_mountain', name: 'White Mountain' },
  { id: 'ipiron', name: 'Ipiron' },
  { id: 'aravell', name: 'Aravell' },
  { id: 'aidmir', name: 'Aidmir' },
  { id: 'midland', name: 'Midland' },
  { id: 'aidmirian_eccitia', name: 'Aidmirian Eccitia' },
  { id: 'eccitia', name: 'Eccitia' },
  { id: 'great_desert', name: 'Great Desert' },
  { id: 'black_forest', name: 'Black Forest' },
  { id: 'north_woods', name: 'North Woods' },
  { id: 'black_forest_road', name: 'Black Forest Road' },
  { id: 'leon', name: 'Leon' },
  { id: 'mercia', name: 'Mercia' },
  { id: 'western_muberk', name: 'Western Muberk' },
  { id: 'eastern_muberk', name: 'Eastern Muberk' },
  { id: 'steppe', name: 'Steppe' },
  { id: 'north_kush', name: 'North Kush' },
  { id: 'white_kush', name: 'White Kush' },
  { id: 'central_kush', name: 'Central Kush' },
  { id: 'west_kush', name: 'West Kush' },
  { id: 'southern_kush', name: 'Southern Kush' },
  { id: 'leon_colonies', name: "Leon's Colonies" },
  { id: 'eastern_isles', name: 'Eastern Isles' },
  { id: 'jungle', name: 'Jungle' },
  { id: 'unknown_land', name: 'Unknown Land' },
  { id: 'unknown_archipelago', name: 'Unknown Archipelago' },
]

/** Provinces of these areas whose center lies inside it are in Eastern Muberk; the rest in Western Muberk. */
export const EASTERN_MUBERK: readonly Pt[] = [
  [1790, 700],
  [2100, 700],
  [2100, 1350],
  [1790, 1350],
]

/** Provinces of `area` whose center lies inside `polygon` belong to `owner` instead of the area's owner. */
export const OWNER_ZONES: readonly { area: string; polygon: readonly Pt[]; owner: string }[] = [
  // The upper half of the Muberk Hills (above y 670, the area's midline) is the Steppe People's.
  {
    area: 'muberk_hills',
    polygon: [
      [1650, 250],
      [1950, 250],
      [1950, 670],
      [1650, 670],
    ],
    owner: 'steppe',
  },
]

export const PINS: readonly Pin[] = [
  // Capitals the sketch marks with a star.
  { name: 'Seirone', at: [585, 295] },
  { name: 'Sarga', at: [125, 480] },
  { name: 'White Mountain', at: [290, 420] },
  { name: 'Ipiron', at: [175, 625] },
  { name: 'Aidmir', at: [420, 1030] },
  { name: 'Leon', at: [1050, 1215] },
  { name: 'Mercia', at: [525, 1345] },
  { name: 'Bolganiye', at: [1880, 965] },
  // Other places on the sketch.
  { name: 'Gate of Seiranii', at: [570, 425] },
  { name: 'Villeas', at: [558, 520] },
  { name: 'Vaskala', at: [560, 630] },
  { name: 'Garainopol', at: [168, 950] },
  { name: 'Aurelopolis', at: [1075, 900] },
  { name: 'Eye of Duchess', at: [164, 1589] },
  { name: "Traveler's Sanctuary", at: [1326, 1549] },
  { name: "Pilgrim's Valley", at: [2594, 245] },
  // Capitals the sketch doesn't mark.
  { name: 'Dagor', at: [800, 150] },
  { name: 'Wodanhall', at: [1500, 330] },
  { name: 'Eccitum', at: [60, 1150] },
  { name: 'Ordu Khan', at: [2080, 640] },
  { name: 'Tolavu', at: [3654, 2265] },
  // The Kush kingdoms' capitals.
  { name: 'Tavrakand', at: [2690, 290] },
  { name: 'Himeshpur', at: [2700, 600] },
  { name: 'Shvetapur', at: [2950, 250] },
  { name: 'Ambaral', at: [3330, 260] },
  { name: 'Kanthira', at: [2830, 700] },
  { name: 'Madhyavar', at: [2580, 980] },
  { name: 'Rajavanti', at: [2720, 790] },
  { name: 'Devakshi', at: [2810, 1080] },
  { name: 'Paschimar', at: [2400, 1150] },
  { name: 'Gorvana', at: [2580, 1250] },
  { name: 'Dakshavan', at: [2800, 1250] },
  { name: 'Taluvar', at: [2850, 1450] },
  // Wasteland.
  { name: 'Roof of Globe', at: [2908, 109] },
  { name: 'Sundering Peaks', at: [2383, 529] },
  { name: 'Seiranii Mountains', at: [714, 413] },
  { name: 'Desert Heart', at: [1454, 753] },
  { name: 'Sierra del Alba', at: [1000, 1990] },
  { name: 'Sierra de los Vientos', at: [2401, 2433] },
  // Seas.
  { name: 'North Sea', at: [130, 100] },
  { name: "Emperor's Bay", at: [420, 1090] },
  { name: 'Mercian Strait', at: [400, 1250] },
  { name: 'Leonese Gulf', at: [1470, 1170] },
  { name: 'Gulf of Muberk', at: [2270, 1300] },
  { name: "Traveler's Passage", at: [1700, 1590] },
  { name: 'Sea of Kush', at: [3190, 1000] },
  { name: 'Eastern Ocean', at: [3400, 1800] },
  { name: 'Western Ocean', at: [150, 1900] },
  { name: 'Colonial Strait', at: [900, 1750] },
  { name: 'Jade Coast', at: [2100, 2000] },
  { name: 'Far Southern Sea', at: [3200, 2550] },
]

export const AREA_PLANS: readonly AreaPlan[] = [
  {
    area: 'white_kush',
    count: 20,
    region: 'white_kush',
    owner: null,
    terrain: 'plains',
    names: [
      'Shvetagarh',
      'Chandrakshetra',
      'Kamalvan',
      'Indrakund',
      'Sitapuri',
      'Bhadravan',
      'Ambujam',
      'Padmaval',
      'Vasantgarh',
      'Sundarghat',
      'Tarangi',
      'Kalyavar',
      'Mrigavan',
      'Shantigarh',
      'Agnikund',
      'Devaghat',
      'Kumudini',
    ],
  },
  {
    area: 'central_kush',
    count: 14,
    region: 'central_kush',
    owner: null,
    terrain: 'plains',
    names: [
      'Suryakhet',
      'Vayupur',
      'Swarnadi',
      'Ketuvar',
      'Rudravan',
      'Gandharvi',
      'Malayavat',
      'Jalapadi',
      'Kanakpur',
      'Pushpaghat',
      'Manikdhar',
    ],
  },
  {
    area: 'north_kush',
    count: 12,
    region: 'north_kush',
    owner: null,
    terrain: 'plains',
    names: [
      'Meghvara',
      'Ratnagar',
      'Hiranyapur',
      'Kesarpur',
      'Nilavan',
      'Varshala',
      'Shikharvan',
      'Dhruvagarh',
      'Himakund',
      'Vanagiri',
    ],
  },
  {
    area: 'west_kush',
    count: 10,
    region: 'west_kush',
    owner: null,
    terrain: 'plains',
    climate: 'tropical',
    names: [
      'Tilakvar',
      'Ashwaghat',
      'Gajavan',
      'Simhakund',
      'Haripal',
      'Vidyapur',
      'Lakshmikhet',
      'Somavar',
    ],
  },
  {
    area: 'southern_kush',
    count: 10,
    region: 'southern_kush',
    owner: null,
    terrain: 'plains',
    climate: 'tropical',
    names: [
      'Bhavaghat',
      'Ujjvala',
      'Ravigarh',
      'Taravan',
      'Nandavar',
      'Prabhavati',
      'Ishvarghat',
      'Amritkund',
    ],
  },
  {
    area: 'aidmir',
    count: 18,
    region: 'aidmir',
    owner: 'aidmir',
    terrain: 'plains',
    names: [
      'Aurenna',
      'Calvenna',
      'Mirandum',
      'Serenia',
      'Valdessa',
      'Portus Lian',
      'Castra Shen',
      'Fortunis',
      'Luminara',
      'Septimia',
      'Corvantum',
      'Hengara',
      'Licinum',
      'Quinara',
      'Ostavia',
      'Varrenum',
      'Jinvalis',
      'Tullara',
    ],
  },
  {
    area: 'midland',
    count: 14,
    region: 'midland',
    owner: 'aidmir',
    terrain: 'plains',
    names: [
      'Chrysara',
      'Kalliopolis',
      'Nikephoria',
      'Myrakion',
      'Kastroneia',
      'Argyrion',
      'Basilikon',
      'Irenopolis',
      'Stavrion',
      'Kerameia',
      'Phokara',
      'Dorylas',
      'Akropylai',
      'Melitara',
    ],
  },
  {
    area: 'aravell',
    count: 12,
    region: 'aravell',
    owner: 'aidmir',
    terrain: 'plains',
    names: [
      'Kaunela',
      'Vilkara',
      'Tervasalo',
      'Jarvenkyla',
      'Dravnik',
      'Lisowo',
      'Brzana',
      'Rautila',
      'Kivenmaa',
      'Ostrela',
      'Marjala',
    ],
  },
  {
    area: 'aidmirian_eccitia',
    count: 6,
    region: 'aidmirian_eccitia',
    owner: 'aidmir',
    terrain: 'plains',
    names: ['Eccitanum', 'Vallum Durn', 'Bricosa', 'Turris Alba', 'Monsvara'],
  },
  {
    area: 'desert_west',
    count: 4,
    region: 'great_desert',
    owner: 'aidmir',
    terrain: 'desert',
    names: ['Arenaria', 'Siccara', 'Ustrina', 'Palmaris'],
  },
  {
    area: 'muberk',
    count: 32,
    region: 'western_muberk',
    owner: 'muberk',
    terrain: 'plains',
    names: [
      'Karasel',
      'Aksuvar',
      'Demirkale',
      'Yenibahar',
      'Kizilpinar',
      'Sarikum',
      'Baharsu',
      'Tuzkapi',
      'Yaylakent',
      'Kumburun',
      'Altinsel',
      'Esenbag',
      'Karacadere',
      'Gokdere',
      'Beyhisar',
      'Ortakoz',
      'Tasliyurt',
      'Narlivadi',
      'Cinarli',
      'Kavakbent',
      'Ilicasu',
      'Selimabad',
      'Ferahkent',
      'Doganbel',
      'Kaleardi',
      'Ormanbey',
      'Sultansu',
      'Mirzabad',
      'Tepekale',
      'Bozyaka',
      'Akcayurt',
      'Erenkapi',
    ],
  },
  {
    area: 'muberk_hills',
    count: 7,
    region: 'western_muberk',
    owner: 'muberk',
    terrain: 'hills',
    names: ['Kayabel', 'Dumandag', 'Karlidag', 'Sisdag', 'Kartaldag', 'Yelkaya', 'Tasdag'],
  },
  {
    area: 'desert_east',
    count: 4,
    region: 'great_desert',
    owner: 'muberk',
    terrain: 'desert',
    names: ['Kumhisar', 'Serapkent', 'Kurakova', 'Susuzbel'],
  },
  {
    area: 'seirone',
    count: 10,
    region: 'seirone',
    owner: 'seirone',
    terrain: 'plains',
    climate: 'cold',
    names: [
      'Kaskimaa',
      'Rautala',
      'Vilnoja',
      'Torvik',
      'Sniegowo',
      'Marienhald',
      'Koskenmaa',
      'Drewnowo',
      'Ahvenlinna',
    ],
  },
  {
    area: 'dagoria',
    count: 9,
    region: 'dagoria',
    owner: 'dagoria',
    terrain: 'plains',
    climate: 'cold',
    names: ['Kharun', 'Tolgai', 'Burgal', 'Sarnai', 'Udrak', 'Velgara', 'Kozlak', 'Orvesk'],
  },
  {
    area: 'sarga',
    count: 5,
    region: 'sarga',
    owner: 'sarga',
    terrain: 'plains',
    climate: 'cold',
    names: ['Sarvik', 'Hallmar', 'Kestland', 'Norvala'],
  },
  {
    area: 'white_mountain',
    count: 4,
    region: 'white_mountain',
    owner: 'white_mountain',
    terrain: 'plains',
    climate: 'cold',
    names: ['Weissfels', 'Heiligenfels', 'Eisenwacht'],
  },
  {
    area: 'ipiron',
    count: 3,
    region: 'ipiron',
    owner: 'ipiron',
    terrain: 'plains',
    climate: 'cold',
    names: ['Ipirka', 'Lomsala'],
  },
  {
    area: 'leon',
    count: 12,
    region: 'leon',
    owner: 'leon',
    terrain: 'plains',
    names: [
      'Valdoro',
      'San Aurelio',
      'Torrealta',
      'Puerto Cielo',
      'Montaraz',
      'Villalumbre',
      'Castelblanca',
      'Alcarena',
      'Robledal',
      'Penasco Real',
      'Santa Brisa',
    ],
  },
  {
    area: 'leon_hills',
    count: 4,
    region: 'leon',
    owner: 'leon',
    terrain: 'hills',
    names: ['Sierra Baja', 'Altozano', 'Los Riscos', 'Cerro Pardo'],
  },
  {
    area: 'black_forest',
    count: 7,
    region: 'black_forest',
    owner: 'black_forest',
    terrain: 'forest',
    names: [
      'Eichholt',
      'Wolfsgrund',
      'Dunkelmark',
      'Hirschwald',
      'Tannhag',
      'Uhlenhorst',
      'Rabenmoor',
    ],
  },
  {
    area: 'black_forest_north',
    count: 5,
    region: 'north_woods',
    owner: 'black_forest',
    terrain: 'forest',
    climate: 'cold',
    names: ['Farnheim', 'Ulmenhain', 'Barenfurt', 'Moosgrund', 'Erlenbruch'],
  },
  {
    area: 'black_forest_road',
    count: 8,
    region: 'black_forest_road',
    owner: 'black_forest',
    terrain: 'forest',
    names: ['Wegrast', 'Handelsfurt', 'Ostweg', 'Karawanhof', 'Steinpfad', 'Grenzwacht'],
  },
  {
    area: 'mercia',
    count: 4,
    region: 'mercia',
    owner: 'mercia',
    terrain: 'plains',
    names: ['Ashcombe', 'Wrenford'],
  },
  {
    area: 'eccitia',
    count: 5,
    region: 'eccitia',
    owner: 'eccitia',
    terrain: 'plains',
    names: ['Durnovac', 'Brennoc', 'Morvadun', 'Lugdavel', 'Vernemac'],
  },
  {
    area: 'steppe',
    count: 10,
    region: 'steppe',
    owner: 'steppe',
    terrain: 'plains',
    names: [
      'Kok Yaila',
      'Altan Sai',
      'Boz Kurgan',
      'Tengir Ozen',
      'Saryk Bel',
      'Kara Jol',
      'Ak Tash',
      'Ulug Dala',
      'Yel Kum',
    ],
  },
  {
    area: 'leon_colonies',
    count: 14,
    region: 'leon_colonies',
    owner: 'leon',
    terrain: 'plains',
    names: [
      'Nueva Leonesa',
      'Puerto Alborada',
      'Santa Rosalba',
      'San Crisanto',
      'Villa Ventura',
      'La Arribada',
      'Fuerte Corona',
      'Puerto Marisol',
      'Santa Clemencia',
      'Nuevo Ardiente',
      'Real del Ocaso',
      'Costa Serena',
      'Bahia Clara',
      'San Ildemar',
    ],
  },
  {
    area: 'eastern_isles',
    count: 2,
    region: 'eastern_isles',
    owner: 'leon',
    terrain: 'plains',
    climate: 'tropical',
    names: ['Isla Promesa', 'Isla Lucero'],
  },
  {
    area: 'jungle',
    count: 10,
    region: 'jungle',
    owner: null,
    terrain: 'jungle',
    climate: 'tropical',
    names: [
      'Tzanoa',
      'Ikuru',
      'Malatze',
      'Ombrasi',
      'Quelaru',
      'Xitomba',
      'Yarunai',
      'Zelkoa',
      'Tumbari',
      'Okevari',
    ],
  },
  {
    area: 'unknown_land',
    count: 12,
    region: 'unknown_land',
    owner: null,
    terrain: 'plains',
    names: [
      'Vharumi',
      'Kessaro',
      'Duanga',
      'Ilemvo',
      'Saruki',
      'Tolomai',
      'Wekkara',
      'Zunduru',
      'Amarak',
      'Belkuri',
      'Orrasu',
      'Nhaveri',
    ],
  },
  {
    area: 'unknown_archipelago',
    count: 4,
    region: 'unknown_archipelago',
    owner: 'archipelago_natives',
    terrain: 'plains',
    climate: 'tropical',
    names: ['Kaivoro', 'Teverai', 'Simuta'],
  },
]

export const SEA = {
  band: 150,
  coastal: 36,
  open: 14,
  names: [
    'Grey Reach',
    'Gull Waters',
    'Whale Road',
    'Stormwater',
    'Amber Shallows',
    'Mistwater',
    'Saltmere',
    'Windward Sea',
    'Leeward Sea',
    'Bright Shoals',
    'Coral Reach',
    'Deepwater',
    'Tidewater',
    'Seal Waters',
    'Kelp Shallows',
    'Pearl Waters',
    'Dolphin Reach',
    'Sunken Banks',
    'Blue Hollow',
    'Moonwater',
    'Starlit Sea',
    'Driftwater',
    'Foam Reach',
    'Sapphire Sea',
    'Long Swell',
    'High Swell',
    "Wreckers' Reach",
    "Sailors' Rest",
    'Albatross Reach',
    'Shark Waters',
    'Calm Belt',
    'Trade Wind Sea',
    'Iron Waters',
    'Grey Swell',
    'Cold Current',
    'Warm Current',
    'Fog Banks',
    'Open Reach',
    'Wide Water',
    'Far Reach',
  ] as readonly string[],
}

/**
 * Painted wasteland before dividing: a sliver of the Black Forest Road along the top edge, north of the Roof
 * of Globe, that touched White Kush.
 */
export const SEALS: readonly (readonly Pt[])[] = [
  [
    [2960, 0],
    [3158, 0],
    [3158, 11],
    [2960, 11],
  ],
]

/** Where the sketch draws mountain or tree symbols. Strokes inside a zone are symbols, not rivers. */
export const TERRAIN_ZONES: readonly Zone[] = [
  // Sarga and the White Mountain.
  {
    terrain: 'mountains',
    polygon: [
      [200, 320],
      [345, 320],
      [425, 360],
      [425, 600],
      [300, 600],
      [215, 470],
    ],
  },
  // The range from the White Mountain down Aidmir's west to Emperor's Bay, and the hills by the Gate.
  {
    terrain: 'mountains',
    polygon: [
      [330, 320],
      [420, 330],
      [610, 330],
      [610, 480],
      [460, 500],
      [420, 560],
      [400, 700],
      [390, 900],
      [380, 1000],
      [330, 1060],
      [290, 1000],
      [290, 700],
      [310, 520],
      [300, 400],
    ],
  },
  // The range in Aidmirian Eccitia.
  {
    terrain: 'mountains',
    polygon: [
      [165, 1130],
      [240, 1130],
      [250, 1330],
      [170, 1330],
    ],
  },
  // Hills north of Emperor's Bay.
  {
    terrain: 'mountains',
    polygon: [
      [410, 920],
      [560, 925],
      [560, 1010],
      [410, 1000],
    ],
  },
  // The Great Desert's southern rim.
  {
    terrain: 'mountains',
    polygon: [
      [1290, 860],
      [1720, 860],
      [1720, 935],
      [1290, 935],
    ],
  },
  // Leon's mountains and the ridge it shares with Muberk.
  {
    terrain: 'mountains',
    polygon: [
      [1000, 960],
      [1250, 920],
      [1720, 960],
      [1720, 1060],
      [1400, 1060],
      [1300, 1120],
      [1250, 1200],
      [1100, 1210],
      [1000, 1150],
    ],
  },
  // The range east of the Great Desert.
  {
    terrain: 'mountains',
    polygon: [
      [1700, 280],
      [1860, 280],
      [1860, 1000],
      [1700, 1000],
    ],
  },
  // The mountains along the Black Forest's southern edge.
  {
    terrain: 'mountains',
    polygon: [
      [960, 520],
      [1960, 520],
      [1960, 610],
      [960, 610],
    ],
  },
  // The mountains north of the Steppe.
  {
    terrain: 'mountains',
    polygon: [
      [1740, 250],
      [2048, 250],
      [2048, 340],
      [1740, 340],
    ],
  },
  // Southern Muberk.
  {
    terrain: 'mountains',
    polygon: [
      [1700, 1160],
      [1900, 1160],
      [1900, 1240],
      [1700, 1240],
    ],
  },
  // Mercia's hills.
  {
    terrain: 'mountains',
    polygon: [
      [440, 1345],
      [495, 1345],
      [495, 1425],
      [440, 1425],
    ],
  },
  // White Kush's mountains.
  {
    terrain: 'mountains',
    polygon: [
      [2874, 420],
      [3270, 420],
      [3270, 500],
      [3000, 560],
      [2950, 680],
      [2874, 680],
    ],
  },
  // The hills between the Steppe and Muberk.
  {
    terrain: 'mountains',
    polygon: [
      [2100, 730],
      [2310, 730],
      [2310, 830],
      [2100, 830],
    ],
  },
  // The Black Forest's trees, where they reach the road.
  {
    terrain: 'forest',
    polygon: [
      [780, 180],
      [1480, 180],
      [1500, 230],
      [1970, 450],
      [1970, 560],
      [990, 560],
      [780, 420],
    ],
  },
]

/** Wasteland is impassable mountains, except the Great Desert's heart. */
export const WASTELAND_TERRAIN: Readonly<Record<string, string>> = { 'Desert Heart': 'desert' }

/** Rectangles [x0, y0, x1, y1] whose long strokes are not rivers. */
export const NOT_RIVERS: readonly (readonly [number, number, number, number])[] = []
