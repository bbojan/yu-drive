# Cars

Eight cars built or sold in Yugoslavia, shown under folk nicknames with no
logos. Every model appears once per race. Rivals always drive in that model's
signature factory colour, so each car on the grid has a different colour.

| Nickname      | Real car               | Built in     | Drive | Length × width (mm) | Signature colour |
|---------------|------------------------|--------------|-------|---------------------|------------------|
| FIĆA 750      | Zastava 750            | Kragujevac   | RWD (rear engine) | 3215 × 1380 | sky blue   |
| JUGO 45       | Yugo 45                | Kragujevac   | FWD   | 3490 × 1548         | Yugo red         |
| KORAL 65      | Yugo Koral 65          | Kragujevac   | FWD   | 3490 × 1560         | white            |
| STOJADIN 101  | Zastava 101            | Kragujevac   | FWD   | 3830 × 1590         | orange           |
| 128 LIMUZINA  | Zastava 128            | Kragujevac   | FWD   | 3860 × 1590         | beige            |
| GOLFIĆ        | VW Golf Mk1 (TAS)      | Sarajevo     | FWD   | 3705 × 1610         | yellow           |
| KATRCA R4     | Renault 4 (IMV)        | Novo Mesto   | FWD   | 3665 × 1485         | green            |
| FLORIDA       | Yugo Florida           | Kragujevac   | FWD   | 4180 × 1690         | silver metallic  |

The player picks from four period colours per car in car select.

## How a car model is built (`src/car/carModel.ts`)

PS2-era car models were a smooth low-poly hull with the detail painted into a
texture, and these cars are built the same way.

1. **Blueprint.** Each car has side and plan profiles in metres, measured
   from the real car: top silhouette, sill line, belt (shoulder) line, plan
   half-width, roof width, windscreen and rear-glass ranges, side window
   openings and door shut lines.
2. **Hull.** `buildHull()` lofts 65 cross-sections along the car. Each section
   has a rounded sill, a flat side up to the belt, then tumblehome into the
   roof. The result is one smooth-shaded closed mesh with end caps. Winding is
   made outward with `MeshBuilder.orientOutward()`.
3. **Texture atlas.** `paintAtlas()` paints a 512×512 texture per car in metre
   coordinates: side view, front and rear views, and top view. It holds windows
   with rubber or chrome frames, door shut lines, handles, rubbing strips, fuel
   flap, indicators and black wheel arches. Alpha encodes the material: paint,
   glass or trim.
4. **Shader.** `carFS` samples the atlas with a hard-select triplanar
   projection using object-space position and normal. Paint is tinted by
   `u_paint`; glass gets a sky reflection and a sharp highlight.
5. **Detail geometry.** Lamps, grilles, bumpers, mirrors, wipers, gutters, the
   Fića's nose moustache and engine-lid louvres, and the Koral's spoiler are
   placed on the hull surface (`surfZ()`). Tail lamps glow when braking.

To tweak a car, edit its entry in `BLUEPRINTS` (shape and painted details)
and in `CARS` in `src/car/cars.ts` (physics, lamps, grille, bumpers, colours).

## Handling

Simple bicycle model with weight transfer, a friction circle, a loose-surface
tyre curve (gravel-rally feel), automatic gearbox and turbo. Per-car values
in `CARS` are mass, power, gearing, grip, CG height and body roll. The Fića is
the only rear-engined, rear-drive car, so its tail is lively.
