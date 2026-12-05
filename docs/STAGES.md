# Stages

Six circuits, one per country. Pick one on the **stage select** screen, which
comes after the title screen. You can also tap or click the stage button on the title screen. Use ← → / D-pad, the arrow buttons, or a tap or
click. Press ENTER or the START button to confirm. The choice is saved in
`localStorage` (`yudrive.stage`).

The stage card shows the country's flag, the town, the country, the conditions,
the lap length and the circuit outline. The weather part of the lap is
coloured on the outline.

| Stage | Country | Light | Weather | Landmarks |
|-------|---------|-------|---------|-----------|
| Skopje – Vodno | Macedonia | Day | Rain on half the lap | Forest road, Millennium Cross, Skopje and the Vardar below |
| Beograd | Serbia | Night | Light rain on half the lap, strong mirror reflections | Lit apartment blocks, sodium street lamps, the Sava and a bridge, New Belgrade, Western City Gate, Temple of Saint Sava, Avala tower |
| Zagreb | Croatia | Golden hour | Dry | Ochre blocks with red roofs, cathedral spires, blue trams, Sljeme tower |
| Mostar | Bosnia and Herzegovina | Sunrise | Dry | The Neretva, the Old Bridge and its towers, stone houses, mosques and minarets, cypresses |
| Bled | Slovenia | Day | Snow on half the lap | The lake, the island church, the castle on its cliff, pine forest, snowy Julian Alps |
| Kotor | Montenegro | Sunny | Dry | Coast road on the bay, old town, Saint Tryphon, town walls up to the fortress, switchbacks, boats |

## How a stage is defined

Every stage is one object in `src/world/stage.ts`:

- `control`: the circuit's control points (x east, z south, y up). The track is a closed
  Catmull-Rom spline through them.
- `height(x, z)`: the natural terrain. The road is then cut into it.
- `light`: sun or moon direction and colour, ambient tint (dry and inside the weather zone), fog, sky
  colours, cloud cover, god-ray amount and `night`.
- `weather` and `wet`: `rain` or `snow` and the part of the lap it covers.
  - Rain darkens the road and adds puddles and planar reflections. `reflBoost` scales the
    reflections (Belgrade 1.9).
  - Snow whitens the road (with wheel tracks), trees and ground, and lowers grip.
- `scenery`: building style and density, street-lamp spacing, the tree mix (pines,
  cypresses, broadleaf), forest canopy and light shafts.
- `country`, `flag`, `cond` and `names`: what the stage card shows. Town and country names are
  transliterated to Cyrillic for Macedonian and Serbian.

At night (`night: 1`):

- Street lamps bake warm light pools into the road, verge, rails and walls.
- Lit windows are an emissive overlay on the facades.
- Lamp heads glow, with additive halos.
- The player's headlights light a cone ahead.
- Car lamps glow, and stars and the moon replace the sun.

Rain and snow are separate per stage: rain plays the full rain hiss, Belgrade's
drizzle is quieter and snow is almost silent.

## Adding a stage

1. Add a `Stage` object to `STAGES` in `src/world/stage.ts`. Keep the circuit
   inside x ±780 and z −690…880 (the detailed terrain), and keep corners above
   about 20 m radius.
2. Add its landmarks to `buildScenery` in `src/world/scenery.ts`.
3. If the country is new, add its flag to `Hud.flag` in `src/hud.ts`.
