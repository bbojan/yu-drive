import { clamp, fbm, smoothstep } from '../util';
import { lang, localName } from '../i18n';

// Stage = track + terrain + light + weather + scenery. Coordinates: x = east,
// z = south, y = up. One stage is live at a time (setStage + rebuild).

export type Weather = 'none' | 'rain' | 'snow';
type V3 = [number, number, number];

export interface StageLight {
  sunDir: V3;        // direction TO the sun (or moon)
  sunColor: V3;
  tint: V3;          // ambient multiplier on dry parts
  wetTint: V3;       // ... inside the weather zone
  fog: V3; fogWet: V3;
  fogDist: number; fogDistWet: number;
  zenith: V3; horizon: V3;
  clouds: number;    // cloud threshold (higher = fewer clouds)
  sunAmount: number; // god rays / shafts
  night: number;     // 0..1: headlights, lamps and lit windows
}

export type Flag = 'MK' | 'SI' | 'HR' | 'BA' | 'RS' | 'CG' | 'IT' | 'GB';
export type BuildStyle = 'none' | 'city' | 'old' | 'stone' | 'chalet' | 'coast';

export interface Scenery {
  style: BuildStyle;
  houses: number;    // chance of a building per roadside slot
  lamps: number;     // street-lamp spacing in metres (0 = none)
  trees: number;     // tree density 0..1
  pine: number;      // share of conifers
  cypress: number;   // share of cypresses
  canopy: boolean;   // branches arching over the road
  shafts: boolean;   // god-ray ribbons
}

export interface Stage {
  id: string;
  country: string;           // Latin (Cyrillic via localName)
  countries?: Record<string, string>;
  flag: Flag;
  scenery: Scenery;
  snowLine?: number;         // terrain above this height is snow-capped
  /** Keep this ground open (no trees / houses), given the nearest road point: views. */
  clearing?: (x: number, z: number, sx: number, sz: number) => boolean;
  /** Latin name (Cyrillic via localName); optional overrides per language id. */
  name: string;
  names?: Record<string, string>;
  banner: string;
  cond: ('night' | 'golden' | 'sunrise' | 'sunny' | 'day' | 'halfRain' | 'halfSnow')[];
  control: V3[];
  weather: Weather;
  wet: [number, number];  // lap fraction where the weather is
  rainAmount: number;     // particle density in the weather zone
  reflBoost: number;      // wet-road mirror strength
  light: StageLight;
  height(x: number, z: number): number;
  /** Sun reaching the ground / car: 1 open, low = shade. */
  shade(x: number, z: number): number;
  ground: V3;     // terrain tint
  farGround: V3;
  waterY?: number;
}

const gauss = (x: number, z: number, cx: number, cz: number, r: number) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));

// ---------------------------------------------------------------- VODNO
const vodnoHeight = (x: number, z: number) => {
  const north = smoothstep(-470, -260, z);
  const amp = 0.3 + 0.7 * north;
  let h = 38 + 0.085 * z;
  h += (fbm(x * 0.0028 + 3.1, z * 0.0028 - 1.7, 5) - 0.5) * 150 * amp;
  const rr = 1 - Math.abs(fbm(x * 0.0055 + 11, z * 0.0042 - 7, 4) * 2 - 1);
  h += (rr * rr - 0.35) * 48 * amp;
  h += (fbm(x * 0.025, z * 0.025, 3) - 0.5) * 9;
  h -= smoothstep(-400, -900, z) * 190;
  h += 230 * gauss(x, z, 60, 780, 380);
  h += smoothstep(1100, 2600, Math.abs(x)) * 260 * fbm(x * 0.001, z * 0.002, 2);
  return Math.max(h, -152 + fbm(x * 0.002, z * 0.002, 2) * 4);
};

const forestShade = (x: number, z: number, open: number) => {
  const dapple = fbm(x * 0.03 + 7, z * 0.03 - 3, 3);
  return clamp(0.32 + open + smoothstep(0.55, 0.7, dapple) * 0.6, 0, 1);
};

const VODNO: Stage = {
  id: 'vodno', country: 'MAKEDONIJA', countries: { it: 'MACEDONIA', en: 'MACEDONIA' }, flag: 'MK',
  scenery: { style: 'none', houses: 0, lamps: 0, trees: 0.85, pine: 0.5, cypress: 0, canopy: true, shafts: true },
  name: 'SKOPJE - VODNO', names: { mk: 'СКОПЈЕ - ВОДНО', sr: 'СКОПЉЕ - ВОДНО' }, banner: 'VODNO FOREST', cond: ['day', 'halfRain'],
  control: [
    [-300, 10, -350], [-60, 11, -372], [180, 14, -352], [360, 20, -290], [455, 28, -170], [430, 36, -40], [380, 42, 60],
    [440, 50, 150], [530, 58, 240], [500, 64, 335], [400, 68, 365], [330, 68, 300], [300, 66, 200], [210, 65, 150],
    [100, 72, 220], [-10, 80, 300], [-150, 76, 310], [-270, 66, 230], [-250, 56, 110], [-330, 46, 10], [-470, 38, -30],
    [-570, 30, -120], [-560, 22, -240], [-460, 14, -330],
  ],
  weather: 'rain', wet: [0.43, 0.97], rainAmount: 1, reflBoost: 1,
  light: {
    sunDir: [0.68, 0.36, 0.38], sunColor: [1.08, 0.93, 0.74], tint: [1.04, 1.0, 0.94], wetTint: [0.72, 0.76, 0.82],
    fog: [0.72, 0.75, 0.78], fogWet: [0.43, 0.46, 0.5], fogDist: 1900, fogDistWet: 230,
    zenith: [0.2, 0.4, 0.78], horizon: [0.84, 0.82, 0.78], clouds: 0.58, sunAmount: 1.05, night: 0,
  },
  height: vodnoHeight,
  shade: (x, z) => forestShade(x, z, smoothstep(-300, -380, z) * 0.7),
  ground: [0.5, 0.5, 0.5], farGround: [0.42, 0.52, 0.36],
};

// -------------------------------------------------------------- BELGRADE
// Night in the city by the Sava: boulevards, a riverside quay, lamp-lit
// streets; light rain on the second half turns the asphalt into a mirror.
const BEOGRAD: Stage = {
  id: 'beograd', country: 'SRBIJA', countries: { it: 'SERBIA', en: 'SERBIA' }, flag: 'RS',
  scenery: { style: 'city', houses: 0.9, lamps: 26, trees: 0.06, pine: 0.1, cypress: 0, canopy: false, shafts: false },
  name: 'BEOGRAD', names: { en: 'BELGRADE', it: 'BELGRADO' }, banner: 'BEOGRAD', cond: ['night', 'halfRain'],
  control: [
    [-420, 2, -300], [-150, 2, -318], [120, 2, -322], [360, 3, -300], [470, 4, -200], [465, 5, -40], [400, 6, 70],
    [300, 7, 110], [260, 8, 220], [180, 9, 330], [20, 9, 350], [-90, 8, 280], [-110, 7, 150], [-230, 5, 110],
    [-390, 4, 130], [-500, 3, 40], [-520, 2, -140],
  ],
  weather: 'rain', wet: [0.42, 0.95], rainAmount: 0.35, reflBoost: 1.9,
  light: {
    sunDir: [-0.35, 0.55, -0.6], sunColor: [0.42, 0.48, 0.66], tint: [0.36, 0.4, 0.56], wetTint: [0.34, 0.37, 0.5],
    fog: [0.06, 0.07, 0.12], fogWet: [0.08, 0.085, 0.12], fogDist: 1100, fogDistWet: 520,
    zenith: [0.01, 0.015, 0.05], horizon: [0.17, 0.12, 0.13], clouds: 0.62, sunAmount: 0, night: 1,
  },
  height: (x, z) => {
    let h = 1.5 + (fbm(x * 0.004, z * 0.004, 3) - 0.5) * 3;
    h -= smoothstep(-360, -395, z) * (1 - smoothstep(-545, -580, z)) * 9; // the Sava between the quay and New Belgrade
    h += 190 * gauss(x, z, 400, 3200, 700); // Avala to the south
    return h;
  },
  shade: () => 0.75,
  ground: [0.42, 0.42, 0.42], farGround: [0.3, 0.32, 0.3], waterY: -4,
};

// ---------------------------------------------------------------- ZAGREB
// Golden hour: ochre Austro-Hungarian blocks, red roofs, avenues of chestnuts,
// a climb to the old upper town and the cathedral's twin spires.
const ZAGREB: Stage = {
  id: 'zagreb', country: 'HRVATSKA', countries: { sl: 'HRVAŠKA', it: 'CROAZIA', en: 'CROATIA' }, flag: 'HR',
  scenery: { style: 'old', houses: 0.8, lamps: 34, trees: 0.12, pine: 0.05, cypress: 0, canopy: false, shafts: true },
  name: 'ZAGREB', names: { it: 'ZAGABRIA' }, banner: 'ZAGREB', cond: ['golden'],
  control: [
    [-380, 2, 0], [-120, 2, -50], [150, 3, -70], [380, 6, -30], [470, 10, 110], [400, 16, 250], [220, 23, 330],
    [20, 28, 320], [-140, 25, 240], [-200, 18, 130], [-330, 11, 190], [-490, 5, 150], [-540, 2, 40],
  ],
  weather: 'none', wet: [0, 0], rainAmount: 0, reflBoost: 1,
  light: {
    sunDir: [-0.78, 0.17, 0.3], sunColor: [1.3, 0.8, 0.46], tint: [1.12, 0.93, 0.76], wetTint: [1.12, 0.93, 0.76],
    fog: [0.86, 0.67, 0.52], fogWet: [0.86, 0.67, 0.52], fogDist: 1500, fogDistWet: 1500,
    zenith: [0.3, 0.38, 0.66], horizon: [1.0, 0.68, 0.42], clouds: 0.64, sunAmount: 1.1, night: 0,
  },
  height: (x, z) => {
    let h = 1.5 + (fbm(x * 0.004, z * 0.004, 3) - 0.5) * 3;
    h += 30 * gauss(x, z, -20, 330, 330); // Gornji grad
    h += smoothstep(-1400, -3200, z) * 520 * (0.6 + 0.4 * fbm(x * 0.0015, 3.3, 3)); // Medvednica
    return h;
  },
  shade: (x, z) => 0.55 + 0.45 * smoothstep(0.35, 0.6, fbm(x * 0.02, z * 0.02, 2)),
  ground: [0.5, 0.48, 0.4], farGround: [0.4, 0.44, 0.3],
};

// ---------------------------------------------------------------- MOSTAR
// Sunrise over the Neretva: the road runs the east bank, the stone old town
// and the arched Old Bridge across the emerald river, then climbs the karst.
const MOSTAR: Stage = {
  id: 'mostar', country: 'BOSNA I HERCEGOVINA', countries: { sl: 'BOSNA IN HERCEGOVINA', it: 'BOSNIA ED ERZEGOVINA', en: 'BOSNIA AND HERZEGOVINA' }, flag: 'BA',
  // nothing between the road and the Neretva, so the Old Bridge stays in view
  clearing: (x, z, sx) => x < sx && x > -70 && z > -480 && z < 380,
  scenery: { style: 'stone', houses: 0.3, lamps: 0, trees: 0.1, pine: 0.15, cypress: 0.45, canopy: false, shafts: true },
  name: 'MOSTAR', banner: 'MOSTAR', cond: ['sunrise'],
  control: [
    [70, 8, -520], [78, 7, -260], [82, 7, -20], [90, 9, 220], [150, 13, 420], [300, 20, 470], [420, 28, 330],
    [400, 36, 140], [330, 42, 0], [420, 36, -170], [380, 26, -360], [250, 17, -520], [150, 11, -600],
  ],
  weather: 'none', wet: [0, 0], rainAmount: 0, reflBoost: 1,
  light: {
    sunDir: [0.82, 0.14, -0.3], sunColor: [1.25, 0.72, 0.62], tint: [1.02, 0.88, 0.86], wetTint: [1.02, 0.88, 0.86],
    fog: [0.84, 0.7, 0.72], fogWet: [0.84, 0.7, 0.72], fogDist: 1300, fogDistWet: 1300,
    zenith: [0.28, 0.36, 0.62], horizon: [1.0, 0.68, 0.58], clouds: 0.6, sunAmount: 1.1, night: 0,
  },
  height: (x, z) => {
    const rx = x + 15; // river axis
    let h = 4 + (fbm(x * 0.006, z * 0.006, 3) - 0.5) * 4;
    h += Math.max(0, x - 50) * 0.11 + Math.max(0, -80 - x) * 0.13; // valley sides
    h -= (1 - smoothstep(30, 48, Math.abs(rx))) * 13; // gorge
    h += smoothstep(450, 1100, x) * 380 * (0.7 + 0.3 * fbm(z * 0.002, 1.7, 3)); // Velež
    h += smoothstep(-500, -1300, x) * 300 * (0.7 + 0.3 * fbm(z * 0.002, 5.1, 3)); // Hum
    const rr = 1 - Math.abs(fbm(x * 0.006 + 4, z * 0.005, 3) * 2 - 1);
    h += rr * rr * 14 * smoothstep(80, 300, Math.abs(rx));
    return h;
  },
  shade: (x, z) => 0.85 + 0.15 * fbm(x * 0.02, z * 0.02, 2),
  ground: [0.56, 0.54, 0.46], farGround: [0.52, 0.5, 0.42], waterY: -6,
};

// ------------------------------------------------------------------ BLED
// Alpine lake with the island church and the castle on its cliff. Pines all
// round; the far side of the lap is snowed in.
export const BLED_A = 380, BLED_B = 270;
const BLED: Stage = {
  id: 'bled', country: 'SLOVENIJA', countries: { it: 'SLOVENIA', en: 'SLOVENIA' }, flag: 'SI', snowLine: 260,
  // the lake side of the road stays open
  clearing: (x, z, sx, sz) => Math.hypot(x / BLED_A, z / BLED_B) < Math.hypot(sx / BLED_A, sz / BLED_B) && Math.hypot(x + 90, z - 40) > 38,
  scenery: { style: 'chalet', houses: 0.08, lamps: 0, trees: 0.7, pine: 0.85, cypress: 0, canopy: false, shafts: true },
  name: 'BLED', banner: 'BLED', cond: ['day', 'halfSnow'],
  control: Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    const wob = 1.13 + 0.06 * Math.sin(a * 3 + 1) + 0.04 * Math.cos(a * 5);
    return [Math.cos(a) * BLED_A * wob, 5 + 5 * Math.sin(a * 2 + 0.5) + 4 * Math.sin(a), Math.sin(a) * BLED_B * wob] as V3;
  }),
  weather: 'snow', wet: [0.45, 0.95], rainAmount: 0.8, reflBoost: 0,
  light: {
    sunDir: [0.42, 0.33, 0.6], sunColor: [1.0, 0.96, 0.9], tint: [0.96, 0.99, 1.05], wetTint: [0.88, 0.92, 1.0],
    fog: [0.76, 0.8, 0.86], fogWet: [0.82, 0.84, 0.88], fogDist: 1600, fogDistWet: 300,
    zenith: [0.3, 0.48, 0.8], horizon: [0.82, 0.86, 0.9], clouds: 0.55, sunAmount: 0.8, night: 0,
  },
  height: (x, z) => {
    const e = Math.hypot(x / BLED_A, z / BLED_B);
    let h: number;
    if (e < 1) h = -9 * smoothstep(1, 0.8, e);
    else h = 1 + (e - 1) * 70 + (fbm(x * 0.004, z * 0.004, 4) - 0.5) * 40 * smoothstep(1.2, 1.6, e);
    h += 13 * gauss(x, z, -90, 40, 30) + 4 * gauss(x, z, -90, 40, 55); // island
    h += 70 * gauss(x, z, 60, -420, 70); // castle cliff
    h += smoothstep(-900, -2600, z) * 900 * (0.55 + 0.45 * fbm(x * 0.0012, 2.2, 4)); // Julian Alps
    h += smoothstep(1400, 3200, Math.abs(x)) * 300 * fbm(x * 0.001, z * 0.002, 2);
    return h;
  },
  shade: (x, z) => forestShade(x, z, 0.25),
  ground: [0.46, 0.52, 0.44], farGround: [0.4, 0.48, 0.38], waterY: 0,
};

// ----------------------------------------------------------------- KOTOR
// Bright sun on the bay: the coast road under the old town walls, then the
// serpentine switchbacks up the mountain and back down along a terrace road.
const KOTOR: Stage = {
  id: 'kotor', country: 'CRNA GORA', countries: { sl: 'ČRNA GORA', it: 'MONTENEGRO', en: 'MONTENEGRO' }, flag: 'CG',
  scenery: { style: 'coast', houses: 0.4, lamps: 0, trees: 0.12, pine: 0.2, cypress: 0.55, canopy: false, shafts: false },
  name: 'KOTOR', names: { it: 'CATTARO' }, banner: 'KOTOR', cond: ['sunny'],
  control: [
    [-520, 3, -105], [-260, 3, -125], [0, 3, -120], [210, 4, -100], [380, 6, -20], [440, 12, 80], [330, 20, 120],
    [200, 28, 150], [190, 36, 215], [330, 44, 240], [450, 52, 285], [440, 60, 360], [300, 68, 400], [120, 66, 400],
    [-120, 52, 330], [-340, 36, 240], [-520, 20, 130], [-600, 8, 10],
  ],
  weather: 'none', wet: [0, 0], rainAmount: 0, reflBoost: 1,
  light: {
    sunDir: [0.45, 0.78, 0.35], sunColor: [1.08, 1.02, 0.92], tint: [1.1, 1.07, 1.0], wetTint: [1.1, 1.07, 1.0],
    fog: [0.7, 0.8, 0.92], fogWet: [0.7, 0.8, 0.92], fogDist: 2800, fogDistWet: 2800,
    zenith: [0.14, 0.36, 0.86], horizon: [0.68, 0.8, 0.94], clouds: 0.78, sunAmount: 0.5, night: 0,
  },
  height: (x, z) => {
    const coast = -140 - 30 * Math.sin(x * 0.004);
    let h = z < coast ? -18 : 1.5 + (z - coast) * 0.17;
    h = z < coast + 12 && z >= coast ? -18 + (z - coast) / 12 * 19.5 : h;
    const rr = 1 - Math.abs(fbm(x * 0.005 + 9, z * 0.004, 4) * 2 - 1);
    h += rr * rr * 26 * smoothstep(coast + 40, coast + 200, z);
    h += smoothstep(450, 1200, z) * 700 * (0.7 + 0.3 * fbm(x * 0.0015, 4.4, 3)); // Lovćen massif
    h += smoothstep(-1200, -2600, z) * 500 * fbm(x * 0.001, 1.1, 3); // far shore of the bay
    return h;
  },
  shade: () => 1,
  ground: [0.56, 0.55, 0.46], farGround: [0.46, 0.5, 0.36], waterY: -1,
};

export const STAGES: Stage[] = [VODNO, BEOGRAD, ZAGREB, MOSTAR, BLED, KOTOR];

let current = Math.max(0, STAGES.findIndex((s) => s.id === (typeof localStorage !== 'undefined' ? localStorage.getItem('yudrive.stage') : null)));

export const stage = () => STAGES[current];
export const stageIndex = () => current;
export function setStage(i: number) {
  current = (i + STAGES.length) % STAGES.length;
  try { localStorage.setItem('yudrive.stage', STAGES[current].id); } catch { /* private mode */ }
}

/** Town name in the UI language (Cyrillic where needed). */
export const stageName = (st: Stage = stage()) => st.names?.[lang().id] ?? localName(st.name);
export const stageCountry = (st: Stage = stage()) => st.countries?.[lang().id] ?? localName(st.country);
