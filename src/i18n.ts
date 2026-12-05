// UI languages of the old federation (plus Trieste). The chosen language also
// decides the player's licence-plate code.

export interface Lang {
  id: string;
  plate: string; // licence-plate code given to the player
  name: string;  // native name shown in the chooser
  cyr: boolean;
}

export const LANGS: Lang[] = [
  { id: 'mk', plate: 'MK', name: 'МАКЕДОНСКИ', cyr: true },
  { id: 'sl', plate: 'SI', name: 'SLOVENŠČINA', cyr: false },
  { id: 'hr', plate: 'HR', name: 'HRVATSKI', cyr: false },
  { id: 'bs', plate: 'BA', name: 'BOSANSKI', cyr: false },
  { id: 'sr', plate: 'RS', name: 'СРПСКИ', cyr: true },
  { id: 'cnr', plate: 'MN', name: 'CRNOGORSKI', cyr: false },
  { id: 'it', plate: 'TS', name: 'ITALIANO', cyr: false },
  { id: 'srl', plate: 'SR', name: 'SRPSKI (LATINICA)', cyr: false },
  { id: 'en', plate: 'MK', name: 'ENGLISH', cyr: false },
];

type Dict = {
  stage: string; place: string; credit: string; pressEnter: string; pressPad: string; keys: string; pad: string;
  language: string; carSelect: string; rows: [string, string, string, string, string, string]; go: string;
  typeName: string; editHint: string; stats: [string, string, string, string, string]; gears: string;
  pos: string; lap: string; time: string; best: string; wet: string; wrongWay: string; finish: string; finalLap: string;
  goMsg: string; cams: [string, string, string]; pause: string; resume: string; restart: string; interlace: string;
  scanlines: string; sound: string; music: string; sfx: string; on: string; off: string; quit: string; results: string; again: string; loading: string;
  live: string; radioOff: string; tuning: string; noSignal: string; pressKey: string;
  blurbs: Record<string, string>;
};

const mk: Dict = {
  stage: 'ЕТАПА', place: 'СКОПЈЕ, МАКЕДОНИЈА', credit: 'игра од', pressEnter: 'ПРИТИСНИ ENTER', pressPad: 'ПРИТИСНИ (A) / START',
  keys: 'СТРЕЛКИ/WASD возење  SPACE рачна  SHIFT турбо  C камера  R ресет  ESC пауза  M радио  N станица  L јазик',
  pad: 'ПАД: стик волан  RT гас  LT кочница  A рачна  B турбо  Y камера  LB станица',
  language: 'ЈАЗИК', carSelect: 'ИЗБОР НА АВТОМОБИЛ', rows: ['АВТОМОБИЛ', 'БОЈА', 'КРУГОВИ', 'ПРЕКАР', 'ЈАЗИК', 'ПОЧНИ ТРКА'], go: 'КРЕНИ',
  typeName: 'ВНЕСИ ИМЕ, ENTER ЗА ОК', editHint: 'ENTER на ПРЕКАР за промена', stats: ['МОЌНОСТ', 'KW/КГ', 'ДРЖЕЊЕ', 'МАКС БРЗ', 'НАКЛОН'], gears: 'брзини',
  pos: 'ПОЗ', lap: 'КРУГ', time: 'ВРЕМЕ', best: 'НАЈ', wet: 'ВЛАЖНО', wrongWay: 'ПОГРЕШЕН ПРАВЕЦ', finish: 'ЦЕЛ', finalLap: 'ПОСЛЕДЕН КРУГ',
  goMsg: 'КРЕНИ!', cams: ['БЛИСКА', 'ДАЛЕЧНА', 'БРАНИК'], pause: 'ПАУЗА', resume: 'ПРОДОЛЖИ', restart: 'РЕСТАРТ', interlace: 'ИНТЕРЛЕЈС',
  scanlines: 'СКЕН ЛИНИИ', sound: 'ЗВУК', music: 'МУЗИКА', sfx: 'ЕФЕКТИ', on: 'ВКЛ', off: 'ИСКЛ', quit: 'ИЗЛЕЗ ВО МЕНИ', results: 'РЕЗУЛТАТИ',
  again: 'ENTER / (A) : ПОВТОРНО     ESC / (B) : МЕНИ', loading: 'СЕ ГРАДИ ВОДНО...',
  live: 'ВО ЖИВО', radioOff: 'ИСКЛ', tuning: 'БАРА...', noSignal: 'НЕМА СИГНАЛ', pressKey: 'ПРИТИСНИ КОПЧЕ',
  blurbs: {
    fica: 'Мотор позади, лесен нос. Задницата сака да те престигне.',
    yugo45: 'Лесен и подвижен. Преден погон, радо влегува во кривина.',
    koral: 'Жешкиот. Пет брзини и лош карактер.',
    stojadin: 'Потежок, стабилен и искрен. Бега напред кога го тераш.',
    osmica: 'Седан со три волумени. Долг багажник, мирен при кочење.',
    golf: 'Коцкест, лесен, брз. Најбрзиот автомобил на патеката.',
    katrca: 'Мека и лебдечка. Се навалува како едрилица, никогаш не се предава.',
    florida: 'Најголемиот тука, најмоќниот. Тежок во серпентините.',
  },
};

const srl: Dict = {
  stage: 'ETAPA', place: 'SKOPLJE, MAKEDONIJA', credit: 'igru je napravio', pressEnter: 'PRITISNI ENTER', pressPad: 'PRITISNI (A) / START',
  keys: 'STRELICE/WASD vožnja  SPACE ručna  SHIFT turbo  C kamera  R reset  ESC pauza  M radio  N stanica  L jezik',
  pad: 'PAD: palica volan  RT gas  LT kočnica  A ručna  B turbo  Y kamera  LB stanica',
  language: 'JEZIK', carSelect: 'IZBOR AUTOMOBILA', rows: ['AUTOMOBIL', 'BOJA', 'KRUGOVI', 'NADIMAK', 'JEZIK', 'POČNI TRKU'], go: 'KRENI',
  typeName: 'UNESI IME, ENTER ZA OK', editHint: 'ENTER na NADIMAK za izmenu', stats: ['SNAGA', 'SNAGA/KG', 'PRIANJANJE', 'MAKS BRZ', 'NAGIB'], gears: 'brzina',
  pos: 'POZ', lap: 'KRUG', time: 'VREME', best: 'NAJ', wet: 'MOKRO', wrongWay: 'POGREŠAN SMER', finish: 'CILJ', finalLap: 'POSLEDNJI KRUG',
  goMsg: 'KRENI!', cams: ['BLIZU', 'DALEKO', 'BRANIK'], pause: 'PAUZA', resume: 'NASTAVI', restart: 'PONOVO', interlace: 'PREPLITANJE',
  scanlines: 'SKEN LINIJE', sound: 'ZVUK', music: 'MUZIKA', sfx: 'EFEKTI', on: 'UKLJ', off: 'ISKLJ', quit: 'IZLAZ U MENI', results: 'REZULTATI',
  again: 'ENTER / (A) : PONOVO     ESC / (B) : MENI', loading: 'GRADI SE VODNO...',
  live: 'UŽIVO', radioOff: 'ISKLJ', tuning: 'TRAŽI...', noSignal: 'NEMA SIGNALA', pressKey: 'PRITISNI TASTER',
  blurbs: {
    fica: 'Motor pozadi, lak nos. Zadnji kraj hoće da te pretekne.',
    yugo45: 'Lak i okretan. Prednji pogon, rado ulazi u krivinu.',
    koral: 'Ljuti. Pet brzina i loša narav.',
    stojadin: 'Teži, stabilan i pošten. Podupravlja kad ga teraš.',
    osmica: 'Limuzina sa tri volumena. Dug gepek, miran pri kočenju.',
    golf: 'Kockast, lak, brz. Najbrži auto na stazi.',
    katrca: 'Mekana i lebdi. Naginje se kao jedrilica, nikad ne odustaje.',
    florida: 'Najveći auto ovde, najjači motor. Težak u serpentinama.',
  },
};

const sr: Dict = {
  ...srl,
  stage: 'ЕТАПА', place: 'СКОПЉЕ, МАКЕДОНИЈА', credit: 'игру је направио', pressEnter: 'ПРИТИСНИ ENTER', pressPad: 'ПРИТИСНИ (A) / START',
  keys: 'СТРЕЛИЦЕ/WASD вожња  SPACE ручна  SHIFT турбо  C камера  R ресет  ESC пауза  M радио  N станица  L језик',
  pad: 'ПАД: палица волан  RT гас  LT кочница  A ручна  B турбо  Y камера  LB станица',
  language: 'ЈЕЗИК', carSelect: 'ИЗБОР АУТОМОБИЛА', rows: ['АУТОМОБИЛ', 'БОЈА', 'КРУГОВИ', 'НАДИМАК', 'ЈЕЗИК', 'ПОЧНИ ТРКУ'], go: 'КРЕНИ',
  typeName: 'УНЕСИ ИМЕ, ENTER ЗА ОК', editHint: 'ENTER на НАДИМАК за измену', stats: ['СНАГА', 'СНАГА/КГ', 'ПРИАЊАЊЕ', 'МАКС БРЗ', 'НАГИБ'], gears: 'брзина',
  pos: 'ПОЗ', lap: 'КРУГ', time: 'ВРЕМЕ', best: 'НАЈ', wet: 'МОКРО', wrongWay: 'ПОГРЕШАН СМЕР', finish: 'ЦИЉ', finalLap: 'ПОСЛЕДЊИ КРУГ',
  goMsg: 'КРЕНИ!', cams: ['БЛИЗУ', 'ДАЛЕКО', 'БРАНИК'], pause: 'ПАУЗА', resume: 'НАСТАВИ', restart: 'ПОНОВО', interlace: 'ПРЕПЛИТАЊЕ',
  scanlines: 'СКЕН ЛИНИЈЕ', sound: 'ЗВУК', music: 'МУЗИКА', sfx: 'ЕФЕКТИ', on: 'УКЉ', off: 'ИСКЉ', quit: 'ИЗЛАЗ У МЕНИ', results: 'РЕЗУЛТАТИ',
  again: 'ENTER / (A) : ПОНОВО     ESC / (B) : МЕНИ', loading: 'ГРАДИ СЕ ВОДНО...',
  live: 'УЖИВО', radioOff: 'ИСКЉ', tuning: 'ТРАЖИ...', noSignal: 'НЕМА СИГНАЛА', pressKey: 'ПРИТИСНИ ТАСТЕР',
  blurbs: Object.fromEntries(Object.entries(srl.blurbs).map(([k, v]) => [k, toCyr(v, 'sr')])),
};

const hr: Dict = {
  ...srl,
  place: 'SKOPJE, MAKEDONIJA', credit: 'igru je napravio',
  music: 'GLAZBA',
  keys: 'STRELICE/WASD vožnja  SPACE ručna  SHIFT turbo  C kamera  R reset  ESC pauza  M radio  N postaja  L jezik',
  pad: 'PAD: palica volan  RT gas  LT kočnica  A ručna  B turbo  Y kamera  LB postaja',
  carSelect: 'ODABIR AUTOMOBILA', rows: ['AUTOMOBIL', 'BOJA', 'KRUGOVI', 'NADIMAK', 'JEZIK', 'KRENI U UTRKU'],
  typeName: 'UPIŠI IME, ENTER ZA OK', editHint: 'ENTER na NADIMAK za izmjenu', gears: 'brzina',
  time: 'VRIJEME', wrongWay: 'POGREŠAN SMJER', finalLap: 'POSLJEDNJI KRUG', restart: 'PONOVNO', quit: 'IZLAZ U IZBORNIK',
  again: 'ENTER / (A) : PONOVNO     ESC / (B) : IZBORNIK', tuning: 'TRAŽIM...', pressKey: 'PRITISNI TIPKU',
  blurbs: {
    fica: 'Motor straga, lagan nos. Stražnji kraj te želi prestići.',
    yugo45: 'Lagan i okretan. Prednji pogon, rado ulazi u zavoj.',
    koral: 'Ljuti. Pet brzina i loša narav.',
    stojadin: 'Teži, stabilan i pošten. Podupravlja kad ga tjeraš.',
    osmica: 'Limuzina s tri volumena. Dug prtljažnik, miran pri kočenju.',
    golf: 'Kockast, lagan, brz. Najbrži auto na stazi.',
    katrca: 'Mekana i lebdi. Naginje se kao jedrilica, nikad ne odustaje.',
    florida: 'Najveći auto ovdje, najjači motor. Težak u serpentinama.',
  },
};

const ijekavian: Partial<Dict> = {
  time: 'VRIJEME', wrongWay: 'POGREŠAN SMJER', finalLap: 'POSLJEDNJI KRUG', editHint: 'ENTER na NADIMAK za izmjenu', pressKey: 'PRITISNI TIPKU',
  blurbs: {
    fica: 'Motor pozadi, lagan nos. Zadnji kraj hoće da te prestigne.',
    yugo45: 'Lagan i okretan. Prednji pogon, rado ulazi u krivinu.',
    koral: 'Ljuti. Pet brzina i loša narav.',
    stojadin: 'Teži, stabilan i pošten. Podupravlja kad ga tjeraš.',
    osmica: 'Limuzina sa tri volumena. Dug gepek, miran pri kočenju.',
    golf: 'Kockast, lagan, brz. Najbrži auto na stazi.',
    katrca: 'Mekana i lebdi. Naginje se kao jedrilica, nikad ne odustaje.',
    florida: 'Najveći auto ovdje, najjači motor. Težak u serpentinama.',
  },
};
const bs: Dict = { ...srl, ...ijekavian, credit: 'igru je napravio' };
const cnr: Dict = { ...srl, ...ijekavian };

const sl: Dict = {
  stage: 'ETAPA', place: 'SKOPJE, MAKEDONIJA', credit: 'igro je naredil', pressEnter: 'PRITISNI ENTER', pressPad: 'PRITISNI (A) / START',
  keys: 'PUŠČICE/WASD vožnja  SPACE ročna  SHIFT turbo  C kamera  R ponastavi  ESC premor  M radio  N postaja  L jezik',
  pad: 'PAD: palica volan  RT plin  LT zavora  A ročna  B turbo  Y kamera  LB postaja',
  language: 'JEZIK', carSelect: 'IZBIRA AVTOMOBILA', rows: ['AVTO', 'BARVA', 'KROGI', 'VZDEVEK', 'JEZIK', 'ZAČNI DIRKO'], go: 'GREMO',
  typeName: 'VPIŠI IME, ENTER ZA OK', editHint: 'ENTER na VZDEVEK za urejanje', stats: ['MOČ', 'MOČ/KG', 'OPRIJEM', 'MAKS HIT', 'NAGIB'], gears: 'prestav',
  pos: 'POZ', lap: 'KROG', time: 'ČAS', best: 'NAJ', wet: 'MOKRO', wrongWay: 'NAPAČNA SMER', finish: 'CILJ', finalLap: 'ZADNJI KROG',
  goMsg: 'GREMO!', cams: ['BLIZU', 'DALEČ', 'ODBIJAČ'], pause: 'PREMOR', resume: 'NADALJUJ', restart: 'ZNOVA', interlace: 'PREPLETANJE',
  scanlines: 'ČRTE', sound: 'ZVOK', music: 'GLASBA', sfx: 'EFEKTI', on: 'VKLOP', off: 'IZKLOP', quit: 'IZHOD V MENI', results: 'REZULTATI',
  again: 'ENTER / (A) : ZNOVA     ESC / (B) : MENI', loading: 'GRADIM VODNO...',
  live: 'V ŽIVO', radioOff: 'IZKLOP', tuning: 'IŠČEM...', noSignal: 'NI SIGNALA', pressKey: 'PRITISNI TIPKO',
  blurbs: {
    fica: 'Motor zadaj, lahek nos. Zadek te hoče prehiteti.',
    yugo45: 'Lahek in okreten. Prednji pogon, rad zavije v ovinek.',
    koral: 'Vroči. Pet prestav in trmast značaj.',
    stojadin: 'Težji, stabilen in pošten. Ko ga priganjaš, podkrmari.',
    osmica: 'Limuzina s tremi prostori. Dolg prtljažnik, miren pri zaviranju.',
    golf: 'Oglat, lahek, hiter. Najhitrejši avto na progi.',
    katrca: 'Mehka in plavajoča. Nagiba se kot jadrnica, nikoli ne obupa.',
    florida: 'Največji avto tukaj, največ moči. Težka v serpentinah.',
  },
};

const it: Dict = {
  stage: 'TAPPA', place: 'SKOPJE, MACEDONIA', credit: 'un gioco di', pressEnter: 'PREMI INVIO', pressPad: 'PREMI (A) / START',
  keys: 'FRECCE/WASD guida  SPAZIO freno a mano  SHIFT turbo  C camera  R reset  ESC pausa  M radio  N stazione  L lingua',
  pad: 'PAD: stick sterzo  RT gas  LT freno  A freno a mano  B turbo  Y camera  LB stazione',
  language: 'LINGUA', carSelect: 'SCELTA AUTO', rows: ['AUTO', 'COLORE', 'GIRI', 'SOPRANNOME', 'LINGUA', 'INIZIA GARA'], go: 'VIA',
  typeName: 'SCRIVI IL NOME, INVIO = OK', editHint: 'INVIO su SOPRANNOME per cambiare', stats: ['POTENZA', 'POT/PESO', 'ADERENZA', 'VEL MAX', 'ROLLIO'], gears: 'marce',
  pos: 'POS', lap: 'GIRO', time: 'TEMPO', best: 'MIGL', wet: 'BAGNATO', wrongWay: 'CONTROMANO', finish: 'TRAGUARDO', finalLap: 'ULTIMO GIRO',
  goMsg: 'VIA!', cams: ['VICINA', 'LONTANA', 'PARAURTI'], pause: 'PAUSA', resume: 'RIPRENDI', restart: 'RICOMINCIA', interlace: 'INTERLACCIO',
  scanlines: 'SCANLINE', sound: 'AUDIO', music: 'MUSICA', sfx: 'EFFETTI', on: 'SÌ', off: 'NO', quit: 'ESCI AL MENU', results: 'RISULTATI',
  again: 'INVIO / (A) : ANCORA     ESC / (B) : MENU', loading: 'COSTRUENDO VODNO...',
  live: 'IN DIRETTA', radioOff: 'SPENTA', tuning: 'SINTONIA...', noSignal: 'NESSUN SEGNALE', pressKey: 'PREMI UN TASTO',
  blurbs: {
    fica: 'Motore dietro, muso leggero. La coda vuole sorpassarti.',
    yugo45: 'Leggera e agile. Trazione anteriore, entra in curva volentieri.',
    koral: 'La cattiva. Cinque marce e un brutto carattere.',
    stojadin: 'Più pesante, piantata e onesta. Sottosterza se la spingi.',
    osmica: 'Berlina a tre volumi. Baule lungo, calma in frenata.',
    golf: "Squadrata, leggera, veloce. L'auto più rapida in gara.",
    katrca: 'Morbida e fluttuante. Si piega come una barca a vela, non molla mai.',
    florida: "L'auto più grande, la più potente. Pesante nei tornanti.",
  },
};

const en: Dict = {
  stage: 'STAGE', place: 'SKOPJE, MACEDONIA', credit: 'a game by', pressEnter: 'PRESS ENTER', pressPad: 'PRESS (A) / START',
  keys: 'ARROWS/WASD drive  SPACE handbrake  SHIFT turbo  C camera  R reset  ESC pause  M radio  N station  L language',
  pad: 'PAD: stick steer  RT gas  LT brake  A handbrake  B turbo  Y camera  LB station',
  language: 'LANGUAGE', carSelect: 'CAR SELECT', rows: ['CAR', 'COLOUR', 'LAPS', 'NICKNAME', 'LANGUAGE', 'START RACE'], go: 'GO',
  typeName: 'TYPE NAME, ENTER TO OK', editHint: 'ENTER on NICKNAME to edit', stats: ['POWER', 'PWR/WT', 'GRIP', 'TOP SPD', 'ROLL'], gears: 'gears',
  pos: 'POS', lap: 'LAP', time: 'TIME', best: 'BEST', wet: 'WET', wrongWay: 'WRONG WAY', finish: 'FINISH', finalLap: 'FINAL LAP',
  goMsg: 'GO!', cams: ['CHASE', 'FAR CHASE', 'BUMPER'], pause: 'PAUSE', resume: 'RESUME', restart: 'RESTART', interlace: 'INTERLACE',
  scanlines: 'SCANLINES', sound: 'SOUND', music: 'MUSIC', sfx: 'SFX', on: 'ON', off: 'OFF', quit: 'QUIT TO MENU', results: 'RESULTS',
  again: 'ENTER / (A) : RACE AGAIN     ESC / (B) : MENU', loading: 'BUILDING VODNO...',
  live: 'LIVE', radioOff: 'OFF', tuning: 'TUNING...', noSignal: 'NO SIGNAL', pressKey: 'PRESS ANY KEY',
  blurbs: {
    fica: 'Rear engine, light nose. The tail wants to overtake you.',
    yugo45: 'Light and nimble. Front-wheel drive, eager to turn in.',
    koral: 'The hot one. Five gears and a bad attitude.',
    stojadin: 'Heavier, planted and honest. Understeers when pushed.',
    osmica: 'Three-box saloon. Long trunk, calm on the brakes.',
    golf: 'Boxy, light, quick. The fastest car in the field.',
    katrca: 'Soft and floaty. Leans like a sailboat, never gives up.',
    florida: 'Biggest car here, most power. Heavy in the hairpins.',
  },
};

const DICTS: Record<string, Dict> = { mk, sl, hr, bs, sr, cnr, it, srl, en };

const KEY = 'yudrive.lang';
const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
// default: Serbian (Cyrillic); the choice is remembered between visits
let current = Math.max(0, LANGS.findIndex((l) => l.id === (saved ?? 'sr')));
const listeners: (() => void)[] = [];

export const lang = () => LANGS[current];
export const T = () => DICTS[LANGS[current].id];
export function setLang(i: number) {
  current = (i + LANGS.length) % LANGS.length;
  try { localStorage.setItem(KEY, LANGS[current].id); } catch { /* private mode */ }
  for (const f of listeners) f();
}
export const cycleLang = (d = 1) => setLang(current + d);
export const langIndex = () => current;
export const onLang = (f: () => void) => listeners.push(f);

/** Latin -> Cyrillic for names (car nicknames, towns, drivers). */
export function toCyr(s: string, variant: 'sr' | 'mk'): string {
  const di: Record<string, string> = { DŽ: 'Џ', Dž: 'Џ', dž: 'џ', LJ: 'Љ', Lj: 'Љ', lj: 'љ', NJ: 'Њ', Nj: 'Њ', nj: 'њ' };
  const map: Record<string, string> = {
    A: 'А', B: 'Б', V: 'В', G: 'Г', D: 'Д', E: 'Е', Ž: 'Ж', Z: 'З', I: 'И', J: 'Ј', K: 'К', L: 'Л', M: 'М', N: 'Н', O: 'О', P: 'П',
    R: 'Р', S: 'С', T: 'Т', U: 'У', F: 'Ф', H: 'Х', C: 'Ц', Č: 'Ч', Š: 'Ш', Ć: variant === 'mk' ? 'Ќ' : 'Ћ', Đ: variant === 'mk' ? 'Ѓ' : 'Ђ',
    Q: 'К', W: 'В', X: 'КС', Y: 'Ј',
  };
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (di[two]) { out += di[two]; i++; continue; }
    const ch = s[i], up = ch.toUpperCase();
    const m = map[up];
    out += m ? (ch === up ? m : m.toLowerCase()) : ch;
  }
  return out;
}

/** Names / places in the current script. */
export function localName(s: string) {
  const l = lang();
  return l.cyr ? toCyr(s, l.id === 'mk' ? 'mk' : 'sr') : s;
}

// ------------------------------------------------------------ stage select
export type Cond = 'night' | 'golden' | 'sunrise' | 'sunny' | 'day' | 'halfRain' | 'halfSnow';
type StageDict = { title: string; lap: string; snow: string; loading: string; load: Record<string, string>; cond: Record<Cond, string> };
const latinBCMS = (snow: string, ijek = true, road = 'CESTA'): StageDict => ({
  title: 'IZBOR STAZE', lap: 'KRUG', snow: ijek ? snow : 'SNEG', loading: 'UČITAVANJE',
  load: { textures: 'TEKSTURE', terrain: 'TEREN', road, town: 'GRAD I ZNAMENITOSTI', forest: 'ŠUMA I VRIJEME', cars: 'AUTOMOBILI' },
  cond: { night: 'NOĆ', golden: 'ZLATNI SAT', sunrise: 'IZLAZAK SUNCA', sunny: 'SUNČANO', day: 'DAN', halfRain: 'POLA STAZE KIŠA', halfSnow: `POLA STAZE ${ijek ? snow : 'SNEG'}` },
});
const STAGE_UI: Record<string, StageDict> = {
  mk: { title: 'ИЗБОР НА ПАТЕКА', lap: 'КРУГ', loading: 'СЕ ВЧИТУВА', load: { textures: 'ТЕКСТУРИ', terrain: 'ТЕРЕН', road: 'ПАТ', town: 'ГРАД И ЗНАМЕНИТОСТИ', forest: 'ШУМА И ВРЕМЕ', cars: 'АВТОМОБИЛИ' }, snow: 'СНЕГ', cond: { night: 'НОЌ', golden: 'ЗЛАТЕН ЧАС', sunrise: 'ИЗГРЕВ', sunny: 'СОНЧЕВО', day: 'ДЕН', halfRain: 'ПОЛА ПАТЕКА ДОЖД', halfSnow: 'ПОЛА ПАТЕКА СНЕГ' } },
  sl: { title: 'IZBIRA PROGE', lap: 'KROG', loading: 'NALAGANJE', load: { textures: 'TEKSTURE', terrain: 'TEREN', road: 'CESTA', town: 'MESTO IN ZNAMENITOSTI', forest: 'GOZD IN VREME', cars: 'AVTOMOBILI' }, snow: 'SNEG', cond: { night: 'NOČ', golden: 'ZLATA URA', sunrise: 'SONČNI VZHOD', sunny: 'SONČNO', day: 'DAN', halfRain: 'POL PROGE DEŽ', halfSnow: 'POL PROGE SNEG' } },
  hr: { ...latinBCMS('SNIJEG'), title: 'ODABIR STAZE' },
  bs: latinBCMS('SNIJEG'),
  sr: { title: 'ИЗБОР СТАЗЕ', lap: 'КРУГ', loading: 'УЧИТАВАЊЕ', load: { textures: 'ТЕКСТУРЕ', terrain: 'ТЕРЕН', road: 'ПУТ', town: 'ГРАД И ЗНАМЕНИТОСТИ', forest: 'ШУМА И ВРЕМЕ', cars: 'АУТОМОБИЛИ' }, snow: 'СНЕГ', cond: { night: 'НОЋ', golden: 'ЗЛАТНИ САТ', sunrise: 'ИЗЛАЗАК СУНЦА', sunny: 'СУНЧАНО', day: 'ДАН', halfRain: 'ПОЛА СТАЗЕ КИША', halfSnow: 'ПОЛА СТАЗЕ СНЕГ' } },
  cnr: latinBCMS('SNIJEG'),
  it: { title: 'SCELTA TRACCIATO', lap: 'GIRO', loading: 'CARICAMENTO', load: { textures: 'TEXTURE', terrain: 'TERRENO', road: 'STRADA', town: 'CITTÀ E MONUMENTI', forest: 'BOSCO E METEO', cars: 'AUTO' }, snow: 'NEVE', cond: { night: 'NOTTE', golden: 'ORA DORATA', sunrise: 'ALBA', sunny: 'SOLE', day: 'GIORNO', halfRain: 'METÀ PIOGGIA', halfSnow: 'METÀ NEVE' } },
  srl: { ...latinBCMS('SNEG', false, 'PUT'), load: { textures: 'TEKSTURE', terrain: 'TEREN', road: 'PUT', town: 'GRAD I ZNAMENITOSTI', forest: 'ŠUMA I VREME', cars: 'AUTOMOBILI' } },
  en: { title: 'SELECT STAGE', lap: 'LAP', loading: 'LOADING', load: { textures: 'TEXTURES', terrain: 'TERRAIN', road: 'ROAD', town: 'TOWN & LANDMARKS', forest: 'TREES & WEATHER', cars: 'CARS' }, snow: 'SNOW', cond: { night: 'NIGHT', golden: 'GOLDEN HOUR', sunrise: 'SUNRISE', sunny: 'SUNNY', day: 'DAY', halfRain: 'HALF RAIN', halfSnow: 'HALF SNOW' } },
};
export const TS = () => STAGE_UI[lang().id];

/** Flag shown next to each language in the chooser. */
export const LANG_FLAG: Record<string, string> = { mk: 'MK', sl: 'SI', hr: 'HR', bs: 'BA', sr: 'RS', cnr: 'CG', it: 'IT', srl: 'RS', en: 'GB' };
