# Languages and plates

The UI language is chosen on the title screen (tap or click a flag in the row, `L` key or
D-pad ← →) or in the LANGUAGE row of car select. The choice is
saved in `localStorage` (`yudrive.lang`). **Serbian (Cyrillic)** is the default.
Each language shows its flag above its plate code (Italiano shows the Italian flag and
English the British one).

The language also sets the **player's licence-plate code** (English drives with the old YU code). The rival who
would carry the same code, or the same name, sits that race out, so all 8 plates on
the grid are different.

| Plate | Language            | Script   | Rival driver |
|-------|---------------------|----------|--------------|
| MK    | Македонски          | Cyrillic | GOCE         |
| SI    | Slovenščina         | Latin    | JANEZ        |
| HR    | Hrvatski            | Latin    | IVICA        |
| BA    | Bosanski            | Latin    | MIRZA        |
| RS    | Српски              | Cyrillic | DRAGAN       |
| MN    | Crnogorski          | Latin    | MILO         |
| I     | Italiano            | Latin    | BRUNO        |
| SR    | Srpski, latinica (Belgrade) | Latin | BRANKO  |
| YU    | English             | Latin    | GOCE (rival GOCE sits out) |

All menu text, HUD labels, in-race messages, car descriptions, radio status
text and the control hints are translated. In Cyrillic languages, car
nicknames, towns and driver names are transliterated at draw time
(`localName()`); Macedonian uses Ќ/Ѓ and Serbian uses Ћ/Ђ.

## Adding a language

1. Add an entry to `LANGS` in `src/i18n.ts` (id, plate code, native name, script).
2. Add a `Dict` with every key (TypeScript reports any missing ones).
3. Add a rival driver with that plate code to `AI_DRIVERS` in `src/main.ts`.
