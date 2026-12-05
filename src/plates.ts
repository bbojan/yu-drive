import { lang } from './i18n';
import { STAGES } from './world/stage';

// Achievement plates: special rear-plate texts unlocked by racing. Progress
// (stages finished / won, unlocked plates, the plate in use) is saved per browser.

export type PlateStyle = 'classic' | 'blue' | 'red' | 'gold';
export interface SpecialPlate { id: PlateId; text: string; style: PlateStyle }
export type PlateId = 'yugo' | 'sfrj' | 'fica' | 'jedinstvo' | 'bratstvo' | 'tito';

/** In unlock order, easiest first. All plates carry the old YU country code. */
export const PLATES: SpecialPlate[] = [
  { id: 'yugo', text: 'YU-GO', style: 'blue' },          // finish a race
  { id: 'sfrj', text: 'SFRJ', style: 'red' },            // win a race
  { id: 'fica', text: 'FIĆA 750', style: 'classic' },    // win in the Fića
  { id: 'jedinstvo', text: 'JEDINSTVO', style: 'blue' }, // win on 3 different stages
  { id: 'bratstvo', text: 'BRATSTVO', style: 'red' },    // finish on all 6 stages
  { id: 'tito', text: 'TITO', style: 'gold' },           // win on all 6 stages
];

interface Progress { finished: string[]; won: string[]; unlocked: PlateId[]; plate: PlateId | '' }
const KEY = 'yudrive.progress';

function load(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { finished: p.finished ?? [], won: p.won ?? [], unlocked: p.unlocked ?? [], plate: p.plate ?? '' };
  } catch {
    return { finished: [], won: [], unlocked: [], plate: '' };
  }
}
const progress = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* private mode */ } };

/** Text as it reads on the plate: the old YU code in front unless it is already there. */
export const plateLabel = (p: SpecialPlate) => (p.text.startsWith('YU') ? p.text : `YU - ${p.text}`);

export const unlockedPlates = () => PLATES.filter((p) => progress.unlocked.includes(p.id));
export const isUnlocked = (id: PlateId) => progress.unlocked.includes(id);
/** Plate in use, or null for the usual "code - nickname" plate. */
export const currentPlate = () => PLATES.find((p) => p.id === progress.plate && isUnlocked(p.id)) ?? null;

/** Step through "nickname" + every unlocked plate. */
export function cyclePlate(d: number) {
  const opts: (PlateId | '')[] = ['', ...unlockedPlates().map((p) => p.id)];
  const i = Math.max(0, opts.indexOf(currentPlate()?.id ?? ''));
  progress.plate = opts[(i + d + opts.length) % opts.length];
  save();
}

/** Record a finished race and return the plates it unlocked. */
export function recordRace(stageId: string, won: boolean, carId: string): SpecialPlate[] {
  if (!progress.finished.includes(stageId)) progress.finished.push(stageId);
  if (won && !progress.won.includes(stageId)) progress.won.push(stageId);
  const all = STAGES.length;
  const earned: Record<PlateId, boolean> = {
    yugo: true,
    sfrj: won,
    fica: won && carId === 'fica',
    jedinstvo: progress.won.length >= 3,
    bratstvo: progress.finished.length >= all,
    tito: progress.won.length >= all,
  };
  const fresh = PLATES.filter((p) => earned[p.id] && !isUnlocked(p.id));
  for (const p of fresh) progress.unlocked.push(p.id);
  save();
  return fresh;
}

/** How far along the next locked plate is, for the hint line. */
export function nextLocked(): SpecialPlate | null {
  return PLATES.find((p) => !isUnlocked(p.id)) ?? null;
}

export const plateProgress = () => ({ won: progress.won.length, finished: progress.finished.length, total: STAGES.length });

// --------------------------------------------------------------- translations
type PlateDict = { row: string; normal: string; fresh: string; hint: Record<PlateId, string> };
const bcms = (ije: boolean, trka: boolean): PlateDict => {
  const pob = ije ? 'pobijedi' : 'pobedi';
  return {
    row: 'TABLICA', normal: ije ? 'S NADIMKOM' : 'SA NADIMKOM', fresh: 'NOVA TABLICA!',
    hint: {
      yugo: trka ? 'završi trku' : 'završi utrku', sfrj: trka ? `${pob} u trci` : `${pob} u utrci`, fica: `${pob} s Fićom`,
      jedinstvo: `${pob} na 3 staze`, bratstvo: 'završi na svih 6 staza', tito: `${pob} na svih 6 staza`,
    },
  };
};
const DICT: Record<string, PlateDict> = {
  mk: { row: 'ТАБЛИЧКА', normal: 'СО ПРЕКАР', fresh: 'НОВА ТАБЛИЧКА!', hint: { yugo: 'заврши трка', sfrj: 'победи во трка', fica: 'победи со Фиќа', jedinstvo: 'победи на 3 патеки', bratstvo: 'заврши на сите 6 патеки', tito: 'победи на сите 6 патеки' } },
  sl: { row: 'TABLICA', normal: 'Z VZDEVKOM', fresh: 'NOVA TABLICA!', hint: { yugo: 'končaj dirko', sfrj: 'zmagaj na dirki', fica: 'zmagaj s Fičkom', jedinstvo: 'zmagaj na 3 progah', bratstvo: 'končaj na vseh 6 progah', tito: 'zmagaj na vseh 6 progah' } },
  hr: bcms(true, false),
  bs: bcms(true, true),
  cnr: bcms(true, true),
  srl: bcms(false, true),
  sr: { row: 'ТАБЛИЦА', normal: 'СА НАДИМКОМ', fresh: 'НОВА ТАБЛИЦА!', hint: { yugo: 'заврши трку', sfrj: 'победи у трци', fica: 'победи са Фићом', jedinstvo: 'победи на 3 стазе', bratstvo: 'заврши на свих 6 стаза', tito: 'победи на свих 6 стаза' } },
  it: { row: 'TARGA', normal: 'CON SOPRANNOME', fresh: 'NUOVA TARGA!', hint: { yugo: 'finisci una gara', sfrj: 'vinci una gara', fica: 'vinci con la Fića', jedinstvo: 'vinci su 3 tracciati', bratstvo: 'finisci tutti i 6 tracciati', tito: 'vinci su tutti i 6 tracciati' } },
  en: { row: 'PLATE', normal: 'NICKNAME', fresh: 'NEW PLATE!', hint: { yugo: 'finish a race', sfrj: 'win a race', fica: 'win in the Fića', jedinstvo: 'win on 3 stages', bratstvo: 'finish all 6 stages', tito: 'win on all 6 stages' } },
};
export const PT = () => DICT[lang().id];

/** Plate colours: [background, text]. */
export const PLATE_COLORS: Record<PlateStyle, [string, string]> = {
  classic: ['#111111', '#eeeeee'],
  blue: ['#1f3fa8', '#ffffff'],
  red: ['#b31b1b', '#ffffff'],
  gold: ['#8a0f0f', '#ffd23a'],
};
