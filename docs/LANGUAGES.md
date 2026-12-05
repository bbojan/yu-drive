# Languages and plates

The UI language is chosen on the title screen (plate row, `L` key, D-pad ← →,
or the touch LANG button) or in the LANGUAGE row of car select. The choice is
saved in `localStorage` (`yudrive.lang`). **Serbian (Cyrillic)** is the default.

The language also sets the **player's licence-plate code**. The rival who
would carry the same code sits that race out, so all 8 plates on the grid are
different.

| Plate | Language            | Script   | Rival driver |
|-------|---------------------|----------|--------------|
| MK    | Македонски          | Cyrillic | GOCE         |
| SI    | Slovenščina         | Latin    | JANEZ        |
| HR    | Hrvatski            | Latin    | IVICA        |
| BA    | Bosanski            | Latin    | MIRZA        |
| RS    | Српски              | Cyrillic | DRAGAN       |
| CG    | Crnogorski          | Latin    | MILO         |
| TS    | Italiano (Trieste)  | Latin    | BRUNO        |
| BG    | Srpski, latinica (Belgrade) | Latin | BRANKO  |

All menu text, HUD labels, in-race messages, car descriptions, radio status
text and the control hints are translated. In Cyrillic languages, car
nicknames, towns and driver names are transliterated at draw time
(`localName()`); Macedonian uses Ќ/Ѓ and Serbian uses Ћ/Ђ.

## Adding a language

1. Add an entry to `LANGS` in `src/i18n.ts` (id, plate code, native name, script).
2. Add a `Dict` with every key (TypeScript reports any missing ones).
3. Add a rival driver with that plate code to `AI_DRIVERS` in `src/main.ts`.
