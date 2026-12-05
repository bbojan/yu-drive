# Architecture

```
src/
  main.ts          game loop, states (title, select, countdown, race, results), cameras, racers
  input.ts         keyboard + gamepad (+ touch via touch.ts) -> Controls and menu actions
  touch.ts         on-screen sticks and buttons for phones
  hud.ts           640x448-ish 2D canvas overlay (menus, race HUD), nearest upscaled
  i18n.ts          languages, dictionaries, Latin -> Cyrillic for names
  radio.ts         car radio widget (Naxi streams via <audio>)
  audio.ts         WebAudio synthesised engines, skids, rain, impacts
  anthem.ts        "Hej, Slaveni" synthesised with WebAudio (title-screen emblem button)
  util.ts          math, seeded RNG, noise
  car/
    cars.ts        car specs (physics + detail placement), mesh assembly, wheels, plates
    carModel.ts    blueprints, hull loft, painted texture atlas
    physics.ts     vehicle model, fixed 120 Hz step
    ai.ts          racing-line driver, overtaking, recovery, rubber band hooks
  render/
    renderer.ts    cameras, render targets, per-frame globals
    shaders.ts     GLSL for world, wet road, cars, sky, sun shafts, rain, post
    materials.ts   ShaderMaterial factories
    textures.ts    procedural canvas textures (asphalt, trees, plates, ...)
    meshBuilder.ts geometry accumulator
    particles.ts   CPU billboard particles (dust, spray, smoke, turbo flames)
  world/
    stage.ts       the six stages: circuit, terrain, light, weather, scenery, flag
    track.ts       closed spline circuit, racing line, speed profile, weather zone
    world.ts       terrain, road, forest, canopy, gantry, shafts, rain/snow, lamp light
    scenery.ts     buildings, street lamps, water and each stage's landmarks
```

## Render pipeline (PS2 look)

1. **Reflection camera** (priority -1): the main camera mirrored about the
   road plane, rendered at 150 lines. The wet road samples it in screen space
   with puddle masks and ripples, which gives pixelated reflections.
2. **Main camera**: renders at 540 internal lines into one of two render
   targets that alternate each frame, so the post pass can mix "fields".
3. **Post camera**: a full-screen quad. It does a nearest upscale, interlace
   field mix, screen-space god rays from the sky mask, 6-bit colour with Bayer
   dither, scanlines and a vignette.

Textures use NEAREST magnification with nearest-mip minification, so they
stay crisp and pixelated instead of bilinear-smooth.

## Simulation

- Fixed 120 Hz physics for all 8 cars, then car-to-car collisions.
- `Track.localize()` projects a car onto the spline for its lateral offset,
  surface height, bank and gravel verges; walls sit just outside the verges.
- The weather is driven by track position: the wet zone spans roughly
  43%–97% of the lap and changes grip, fog, rain particles and reflections.

## AI and rubber band

`AIDriver` follows the precomputed racing line with pure pursuit, brakes to a
curvature-based speed profile, steers around slower cars and backs off walls
when stuck. Every frame the race sets, per rival:

- **behind the player**: higher target speed, up to +70% power, +12% grip,
  and turbo on straights when more than 30 m back;
- **ahead of the player**: target speed and power scaled down the further
  ahead it is.

This keeps the pack within a few dozen metres of the player.

## Debugging

`window.game` exposes the game object. `game.orbit = { i, a, d, h }` orbits the
camera around racer `i` (showroom view), and `game.debugNoHud = true` hides
the HUD.
