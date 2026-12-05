# YU DRIVE

A PS2-era style rally-flavoured circuit racer in the browser. You race seven CPU
drivers in Yugoslav-era cars on six stages, one per country:

- **Vodno** above Skopje: forest, with rain on half the lap.
- **Belgrade**: at night, with light rain and mirror-wet streets on half the lap.
- **Zagreb**: at golden hour.
- **Mostar**: at sunrise, over the Old Bridge.
- **Bled**: by the lake, with snow on half the lap.
- **Kotor**: on the sunny bay.

*A game by Bojan Bozinovski - Bush.*

Built with **PlayCanvas** and **TypeScript**, bundled with **Vite**.

## Run

```bash
npm install
```

```bash
npm run dev
```

The dev server runs at http://localhost:5199.

```bash
npm run build
```

`npm run build` writes a static build to `dist/`. You can host that folder on any static web server.

```bash
npm run typecheck
```

### Deploy to GitHub Pages

The repo includes a GitHub Actions workflow, `.github/workflows/pages.yml`. On
every push to `main` it builds the game and publishes `dist/` to GitHub
Pages. The Vite `base` is `./`, so the build works under any repository name.

Step-by-step instructions are in [DEPLOY.md](DEPLOY.md). In short:

1. Create a GitHub repository and push this project to its `main` branch.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push, or run the workflow by hand from the **Actions** tab. The game is then live at
   `https://<user>.github.io/<repo>/`.

The radio streams are HTTPS, so they play on the Pages site too.

### URL switches

| Switch        | Effect                                                     |
|---------------|------------------------------------------------------------|
| `?autopilot`  | Skips the menus; the AI drives your car (demo / testing)   |
| `?touch`      | Forces the on-screen touch controls on a desktop browser   |
| `?notouch`    | Hides the touch controls on a phone or tablet              |

## Controls

| Action       | Keyboard          | Gamepad        | Touch                         |
|--------------|-------------------|----------------|-------------------------------|
| Steer        | ← → / A D         | Left stick     | Left circular stick (← →)     |
| Gas          | ↑ / W             | RT             | Right circular stick up       |
| Brake / rev. | ↓ / S             | LT / X         | Right circular stick down     |
| Handbrake    | Space             | A / RB         | HB button                     |
| Turbo        | Shift             | B              | TURBO button (also full gas)  |
| Camera       | C                 | Y              | CAM button                    |
| Reset car    | R                 | Select         | –                             |
| Pause        | Esc / P           | Start          | II button                     |
| Language     | L                 | D-pad ← → on the title screen | Tap a plate   |
| Radio on/off | M                 | –              | Radio button (top left)       |
| Next station | N (Shift+N back)  | LB             | Radio panel                   |

Menus also work with a mouse click or a tap directly on an item, so there are
no on-screen menu buttons. The touch sticks and race buttons appear only on
phones and tablets (devices whose main pointer is a finger), not on laptops or
desktops, even with a touch screen. Use `?touch` to force them on.

Turbo adds 60% drive while held. The tank lasts about 5 s and refills in about
20 s. The TURBO gauge sits next to the tacho.

## Features

- **6 stages** with their own light, weather and landmarks, picked on a stage
  card with the country's flag. See [docs/STAGES.md](docs/STAGES.md).
- **8 cars**, each built from its real dimensions. They go by folk nicknames and
  carry no logos. See [docs/CARS.md](docs/CARS.md).
- **9 UI languages** (8 regional languages plus English). The language you choose also sets your licence-plate
  code. See [docs/LANGUAGES.md](docs/LANGUAGES.md).
- **Licence plates**: your nickname goes on the rear plate, e.g. `RS - BOJAN`.
  Rivals carry the other codes.
- **Achievement plates**: racing unlocks special plates. Pick one in the PLATE
  row of car select. They are saved per browser, and demo (`?autopilot`) races don't count.

  | Plate | How to unlock |
  |-------|---------------|
  | `YU-GO` | Finish a race |
  | `YU - SFRJ` | Win a race |
  | `YU - FIĆA 750` | Win in the Fića |
  | `YU - JEDINSTVO` | Win on 3 different stages |
  | `YU - BRATSTVO` | Finish on all 6 stages |
  | `YU - TITO` | Win on all 6 stages |
- **Car radio** with six Naxi stations. Ex-YU Rock starts on the first
  click or key press. The station name shows under the radio button, and at
  the top centre of the screen when it changes.
- **Anthem button**: the emblem at the top right of the title screen plays
  "Hej, Slaveni", synthesised in the browser (no recording). The radio
  pauses while it plays and comes back when it ends. Press it again to stop.
- **Easter egg**: type Y then U, or click / tap the TURBO label on the race gauges, for ten psychedelic seconds (tap the label again to stop early). The world waves,
  textures swim, rainbow rings roll out, and the picture swirls with ghost trails.
- The nickname is remembered in the browser.
- **Arcade rubber band**: the pack always stays close to you. Cars behind you
  get extra power and grip and use turbo on straights; cars ahead ease off.
  This is unfair on purpose, so every lap is a fight.
- **PS2 look**: a 540-line internal resolution, interlaced fields, nearest-filtered
  textures, 6-bit dithered colour, scanlines, god rays and pixelated
  road reflections in the rain.
- Keyboard, gamepad (with rumble) and phone touch controls.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): code layout, render pipeline, physics and AI
- [docs/CARS.md](docs/CARS.md): the cars and how their models are built
- [docs/LANGUAGES.md](docs/LANGUAGES.md): languages, plates and drivers
- [docs/STAGES.md](docs/STAGES.md): the stages and how to add one
