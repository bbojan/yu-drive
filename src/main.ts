import * as pc from 'playcanvas';
import { Track, sunlightAt, HALF_WIDTH } from './world/track';
import { World, BuildStep } from './world/world';
import { STAGES, stage, stageIndex, setStage } from './world/stage';
import { makeTextures, plateTexture, Textures } from './render/textures';
import { Renderer } from './render/renderer';
import { Particles } from './render/particles';
import * as M from './render/materials';
import { CARS, CarSpec, buildCarMesh, buildWheelMesh, plateQuad } from './car/cars';
import { CarPhysics, Controls } from './car/physics';
import { AIDriver } from './car/ai';
import { Input, MenuAction } from './input';
import { Audio } from './audio';
import { Hud, RaceRow } from './hud';
import { clamp, lerp, rng } from './util';
import { Radio } from './radio';
import { Anthem } from './anthem';
import { T, TS, lang, cycleLang, onLang, setLang } from './i18n';
import { SpecialPlate, currentPlate, cyclePlate, recordRace, PLATE_COLORS, plateLabel } from './plates';

type State = 'loading' | 'title' | 'stage' | 'select' | 'countdown' | 'race' | 'results';
// Rivals: plate code of another republic / city + a name from there. The one
// whose code matches the player's language-chosen plate sits this race out.
const AI_DRIVERS: [string, string][] = [
  ['MK', 'GOCE'],    // Macedonia
  ['SI', 'JANEZ'],   // Slovenia
  ['HR', 'IVICA'],   // Croatia
  ['BA', 'MIRZA'],   // Bosnia and Herzegovina
  ['RS', 'DRAGAN'],  // Serbia
  ['MN', 'MILO'],    // Montenegro
  ['I', 'BRUNO'],    // Italy
  ['SR', 'BRANKO'],  // Belgrade
];
const DT = 1 / 120;
/** 0..1 smoothstep, clamped. */
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

interface Racer {
  spec: CarSpec;
  color: number[];
  name: string;
  plate: string;
  phys: CarPhysics;
  ai: AIDriver | null;
  root: pc.Entity;
  body: pc.Entity;
  wheels: pc.Entity[];
  pivots: pc.Entity[];
  mat: pc.ShaderMaterial;
  nickTex: pc.Texture;
  nickMat: pc.ShaderMaterial;
  atlas: pc.Texture;
  blob: pc.Entity;
  progress: number;
  maxLap: number;
  lapStart: number;
  best: number | null;
  last: number | null;
  finish: number | null;
  shade: number;
  bodyPitch: number;
  bodyRoll: number;
  bounce: number;
  wrongTime: number;
  isPlayer: boolean;
}

class Game {
  app: pc.Application;
  track = new Track();
  world: World;
  tex!: Textures;
  r!: Renderer;
  particles!: Particles;
  input = new Input();
  audio = new Audio();
  radio = new Radio();
  anthem = new Anthem();
  private radioBeforeAnthem = false;
  private tripStart = -99;
  private tripEnd = -99;
  hud: Hud;
  hudCanvas: HTMLCanvasElement;
  nickInput: HTMLInputElement;
  state: State = 'loading';
  racers: Racer[] = [];
  player!: Racer;
  time = 0;
  stateTime = 0;
  raceTime = 0;
  acc = 0;
  laps = 3;
  carIdx = 0;
  colorIdx = 0;
  selRow = 0;
  // empty = the chosen country's default name (see playerName); remembered per browser
  nickname = (() => { try { return localStorage.getItem('yudrive.nick') ?? ''; } catch { return ''; } })();
  editingNick = false;
  paused = false;
  pauseSel = 0;
  camMode = 1; // start in the far chase camera
  camNameT = 0;
  camPos = new pc.Vec3();
  camLook = new pc.Vec3();
  camInit = false;
  camYaw = 0;
  camHeight = 0;
  shake = 0;
  message: string | null = null;
  messageT = 0;
  lastCount = 4;
  sky!: pc.Entity;
  results: RaceRow[] = [];
  autopilot = new URLSearchParams(location.search).has('autopilot');
  debugNoHud = false;
  orbit: { i: number; a: number; d: number; h: number } | null = null;
  worldRoot: pc.Entity | null = null;
  loadInfo = { step: '', frac: 0 };
  freshPlates: SpecialPlate[] = [];
  stagePick = stageIndex();
  private previews = new Map<number, Track>();
  /** Rain hiss level: full rain, a drizzle in Belgrade, near silence in snow. */
  get rainNoise() {
    const st = stage();
    return st.weather === 'rain' ? Math.min(1, 0.3 + st.rainAmount) : st.weather === 'snow' ? 0.15 : 0;
  }

  constructor() {
    const canvas = document.getElementById('gl') as HTMLCanvasElement;
    this.hudCanvas = document.getElementById('hud') as HTMLCanvasElement;
    this.nickInput = document.getElementById('nick') as HTMLInputElement;
    this.app = new pc.Application(canvas, { graphicsDeviceOptions: { antialias: false, alpha: false } });
    this.app.graphicsDevice.maxPixelRatio = Math.min(window.devicePixelRatio, 1.5);
    this.app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
    window.addEventListener('resize', () => this.app.resizeCanvas());
    this.world = new World(this.track);
    this.hud = new Hud(this.hudCanvas, this.track);
    this.hud.loading(TS().load.textures, 0);
    this.hud.touchLayout = this.input.touch.enabled;
    this.input.touch.skipAt = (x, y) => {
      const r = this.hudCanvas.getBoundingClientRect();
      return this.hud.hitAt(((x - r.left) / r.width) * this.hud.w, ((y - r.top) / r.height) * this.hud.h) === 'trip';
    };
    // menus react to direct taps / clicks on their items
    window.addEventListener('pointerdown', (e) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('#radio')) return;
      const r = this.hudCanvas.getBoundingClientRect();
      const id = this.hud.hitAt(((e.clientX - r.left) / r.width) * this.hud.w, ((e.clientY - r.top) / r.height) * this.hud.h);
      // the TURBO label on the gauges works mid-race too, even over the touch sticks
      if (id === 'trip') { this.input.tripRequested = true; return; }
      if (t?.closest('#touch')) return;
      if (this.state === 'race' && !this.paused) return;
      if (this.state === 'countdown' || this.state === 'loading') return;
      if (id) this.onTap(id);
    });
    // mouse: show a hand over anything clickable
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = this.hudCanvas.getBoundingClientRect();
      let id = this.hud.hitAt(((e.clientX - r.left) / r.width) * this.hud.w, ((e.clientY - r.top) / r.height) * this.hud.h);
      if (this.state === 'race' && !this.paused && id !== 'trip') id = null; // mid-race only the TURBO label is a button
      document.body.style.cursor = id && id !== 'title' && id !== 'results' ? 'pointer' : '';
    });
    // new language -> new plate for the player (and a rival swap) while in the menus
    onLang(() => { if (this.state === 'title' || this.state === 'select' || this.state === 'stage') this.buildRacers(); });
    this.nickInput.value = this.nickname;
    this.nickInput.addEventListener('input', () => {
      this.nickname = this.nickInput.value.replace(/[^\p{L}\p{N} .\-_!]/gu, '').slice(0, 12);
      this.nickInput.value = this.nickname;
    });
    this.nickInput.addEventListener('blur', () => this.stopNickEdit());
    // build after the loading frame shows
    setTimeout(() => this.init(), 30);
  }

  /**
   * Run build steps one per frame and show each on the loading screen, with
   * progress weighted by how long each step takes.
   */
  private async runSteps(steps: BuildStep[], draw: boolean) {
    const total = steps.reduce((a, s) => a + s[1], 0);
    let done = 0;
    for (const [key, cost, fn] of steps) {
      this.loadInfo = { step: TS().load[key], frac: done / total };
      if (draw) this.hud.loading(this.loadInfo.step, this.loadInfo.frac);
      // let the browser paint the loading screen before the heavy work
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      fn();
      done += cost;
    }
    this.loadInfo = { step: TS().load.cars, frac: 1 };
    if (draw) this.hud.loading(this.loadInfo.step, 1);
  }

  private async init() {
    const app = this.app;
    let world!: { root: pc.Entity; steps: BuildStep[] };
    await this.runSteps([
      ['textures', 1, () => { this.tex = makeTextures(app.graphicsDevice); this.r = new Renderer(app); world = this.world.build(app, this.tex, this.r.layers); }],
    ], true);
    await this.runSteps([...world.steps, ['cars', 1, () => {
      this.particles = new Particles(app, this.r.layers.fx);
      this.buildSky();
      this.buildRacers();
    }]], true);
    this.worldRoot = world.root;
    app.on('update', (dt: number) => this.update(dt));
    app.start();
    this.setState('title');
    window.addEventListener('pointerdown', () => this.audio.start());
    window.addEventListener('keydown', () => this.audio.start());
    if (this.autopilot) { this.setupRace(); this.setState('countdown'); }
    (window as unknown as { game: Game }).game = this;
  }

  private buildSky() {
    // low-poly dome
    const mb: number[] = [], idx: number[] = [];
    const R = 3000, SEG = 16, RINGS = 8;
    for (let j = 0; j <= RINGS; j++) {
      const v = -0.25 + (j / RINGS) * 1.25;
      const phi = (v * Math.PI) / 2;
      for (let i = 0; i <= SEG; i++) {
        const th = (i / SEG) * Math.PI * 2;
        mb.push(Math.cos(phi) * Math.cos(th) * R, Math.sin(phi) * R, Math.cos(phi) * Math.sin(th) * R);
      }
    }
    for (let j = 0; j < RINGS; j++)
      for (let i = 0; i < SEG; i++) {
        const a = j * (SEG + 1) + i, b = a + SEG + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(new Float32Array(mb));
    mesh.setIndices(new Uint16Array(idx));
    mesh.update();
    const mi = new pc.MeshInstance(mesh, M.skyMaterial(this.tex.clouds));
    mi.cull = false;
    this.sky = new pc.Entity('sky');
    this.sky.addComponent('render', { meshInstances: [mi], layers: [this.r.layers.world.id] });
    this.app.root.addChild(this.sky);
  }

  private makeRacer(spec: CarSpec, color: number[], name: string, isPlayer: boolean, plate = lang().plate): Racer {
    const device = this.app.graphicsDevice;
    const root = new pc.Entity(name);
    const body = new pc.Entity('body');
    root.addChild(body);
    const build = buildCarMesh(device, spec);
    const mat = M.carMaterial(color, build.atlas);
    body.addComponent('render', { meshInstances: [new pc.MeshInstance(build.mesh, mat)], layers: [this.r.layers.world.id] });
    // Yugoslav-style plates: the driver's name goes on the rear plate; the
    // player can show an unlocked special plate instead
    const sp = isPlayer ? currentPlate() : null;
    const nickTex = sp ? plateTexture(device, '', plateLabel(sp), PLATE_COLORS[sp.style]) : plateTexture(device, plate, name);
    const nickMat = M.worldMaterial(nickTex, 0, false);
    const pq = plateQuad(device, 0.52, 0.13);
    const rearPlate = new pc.Entity('plateRear');
    rearPlate.addComponent('render', { meshInstances: [new pc.MeshInstance(pq, nickMat)], layers: [this.r.layers.world.id] });
    rearPlate.setLocalPosition(0, build.plateRear.y, build.plateRear.z);
    body.addChild(rearPlate);
    const frontTex = plateTexture(device, plate, `${100 + Math.floor(Math.random() * 899)}-${10 + Math.floor(Math.random() * 89)}`);
    const frontPlate = new pc.Entity('plateFront');
    frontPlate.addComponent('render', { meshInstances: [new pc.MeshInstance(pq, M.worldMaterial(frontTex, 0, false))], layers: [this.r.layers.world.id] });
    frontPlate.setLocalPosition(0, build.plateFront.y, build.plateFront.z);
    frontPlate.setLocalEulerAngles(0, 180, 0);
    body.addChild(frontPlate);
    const wheelMesh = buildWheelMesh(device, spec.wheelR, 0.18);
    const wheels: pc.Entity[] = [], pivots: pc.Entity[] = [];
    const tw = build.wheelX;
    for (const [x, z] of [[-tw, build.wheelZ[0]], [tw, build.wheelZ[0]], [-tw, build.wheelZ[1]], [tw, build.wheelZ[1]]]) {
      const pivot = new pc.Entity('pivot');
      pivot.setLocalPosition(x, spec.wheelR, z);
      const w = new pc.Entity('wheel');
      w.addComponent('render', { meshInstances: [new pc.MeshInstance(wheelMesh, mat)], layers: [this.r.layers.world.id] });
      pivot.addChild(w);
      root.addChild(pivot);
      wheels.push(w);
      pivots.push(pivot);
    }
    // blob shadow
    const bm = new pc.Mesh(device);
    const hl = spec.shape.L / 2 + 0.3, hw = spec.shape.W / 2 + 0.25;
    bm.setPositions(new Float32Array([-hw, 0.06, -hl, hw, 0.06, -hl, hw, 0.06, hl, -hw, 0.06, hl]));
    bm.setUvs(0, new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]));
    bm.setIndices(new Uint16Array([0, 2, 1, 0, 3, 2]));
    bm.update();
    const blob = new pc.Entity('blob');
    blob.addComponent('render', { meshInstances: [new pc.MeshInstance(bm, M.blobMaterial())], layers: [this.r.layers.fx.id] });
    root.addChild(blob);
    this.app.root.addChild(root);
    return {
      spec, color, name, plate, phys: new CarPhysics(spec), ai: null, root, body, wheels, pivots, mat, nickTex, nickMat, blob, atlas: build.atlas,
      progress: 0, maxLap: 0, lapStart: 0, best: null, last: null, finish: null, shade: 1, bodyPitch: 0, bodyRoll: 0, bounce: 0, wrongTime: 0, isPlayer,
    };
  }

  private destroyRacer(r: Racer) {
    r.root.destroy();
    r.nickTex.destroy();
    r.atlas.destroy();
  }

  /** Player + the seven other cars, each model appearing once. */
  private buildRacers() {
    for (const r of this.racers) this.destroyRacer(r);
    this.racers = [];
    const R = rng(Math.floor(Math.random() * 1e9));
    const others = CARS.map((_, i) => i).filter((i) => i !== this.carIdx);
    others.sort(() => R() - 0.5);
    const me = this.playerName.toUpperCase();
    // no rival shares the player's plate code or name (8 drivers for 7 seats)
    const drivers = AI_DRIVERS.filter(([p, n]) => p !== lang().plate && n !== me).sort(() => R() - 0.5);
    others.forEach((ci, k) => {
      const spec = CARS[ci];
      const col = spec.colors[0]; // each model in its signature factory colour
      const rc = this.makeRacer(spec, col, drivers[k][1], false, drivers[k][0]);
      // faster cars get slightly more conservative drivers so the field stays mixed
      rc.ai = new AIDriver(0.86 + R() * 0.1, 0.5 + R() * 0.5);
      this.racers.push(rc);
    });
    const pspec = CARS[this.carIdx];
    this.player = this.makeRacer(pspec, pspec.colors[this.colorIdx % pspec.colors.length], this.playerName, true);
    if (this.autopilot) this.player.ai = new AIDriver(0.95, 0.5);
    this.racers.push(this.player); // player starts at the back of the grid
    this.gridRacers();
  }

  private gridRacers() {
    const step = this.track.length / this.track.count;
    this.racers.forEach((r, k) => {
      const row = Math.floor(k / 2);
      const back = 7 + row * 9 + (k % 2) * 3;
      const idx = -Math.round(back / step);
      r.phys.place(this.track, idx, k % 2 ? 2.8 : -2.8);
      r.progress = -back;
      r.maxLap = 0;
      r.lapStart = 0;
      r.best = r.last = r.finish = null;
      r.wrongTime = 0;
      this.syncVisual(r, 0);
    });
  }

  private setupRace() {
    this.buildRacers();
    this.raceTime = 0;
    this.camInit = false;
    this.message = null;
    this.lastCount = 4;
  }

  private setState(s: State) {
    this.state = s;
    this.stateTime = 0;
    if (s === 'title' || s === 'select') this.audio.silenceCars();
  }

  // ------------------------------------------------------------------ update
  private update(dtRaw: number) {
    const dt = Math.min(dtRaw, 1 / 20);
    this.time += dt;
    this.stateTime += dt;
    this.input.poll();
    this.radio.pollPad();
    // Y-U / TURBO-label easter egg: 10 s of trippy world, faded in and out; asking
    // again while it runs fades it out early (a toggle)
    if (this.input.tripRequested) {
      this.input.tripRequested = false;
      if (this.r.trip > 0 && this.tripEnd - this.time > 1.6) this.tripEnd = this.time + 1.2;
      else { this.tripStart = this.time; this.tripEnd = this.time + 10; }
    }
    const tt = this.time;
    this.r.trip = tt >= this.tripStart && tt < this.tripEnd ? smooth((tt - this.tripStart) / 1.2) * smooth((this.tripEnd - tt) / 1.6) : 0;
    // radio switched on by hand during the anthem: the radio wins
    if (this.anthem.playing && this.radio.playing) { this.anthem.stop(); this.radioBeforeAnthem = false; }
    const actions = this.input.consume();
    this.input.touch.setMode((this.state === 'race' || this.state === 'countdown') && !this.paused ? 'race' : 'menu');
    if (actions.includes('lang')) cycleLang(1);
    this.r.resize();
    // HUD: 448 lines on landscape; portrait gets a 400-wide, tall canvas
    const ar = this.r.aspect;
    this.hud.cssScale = this.hud.w / Math.max(1, this.hudCanvas.clientWidth);
    this.hud.resize(ar >= 1 ? Math.round(448 * ar) : 400, ar >= 1 ? 448 : Math.round(400 / ar));
    this.hud.clear();

    switch (this.state) {
      case 'title': this.updateTitle(actions); break;
      case 'stage': this.updateStage(actions); break;
      case 'loading': this.hud.loading(this.loadInfo.step, this.loadInfo.frac); break;
      case 'select': this.updateSelect(actions); break;
      case 'countdown': this.updateCountdown(actions, dt); break;
      case 'race': this.updateRace(actions, dt); break;
      case 'results': this.updateResults(actions, dt); break;
    }

    if (this.debugNoHud) this.hud.clear();
    this.sky.setPosition(this.r.camera.getPosition());
    this.particles.update(this.paused ? 0 : dt, this.r.camera);
    // weather follows the camera's position on the lap
    const cp = this.r.camera.getPosition();
    const L = this.track.localize(cp.x, cp.z, this.player?.phys.trackIdx ?? -1);
    this.r.rain = lerp(this.r.rain, L.wet, Math.min(1, dt * 1.2));
    this.r.reflOn = true;
    this.r.planeY = this.track.surfaceY(L.cy, L.bank, clamp(L.lat, -HALF_WIDTH, HALF_WIDTH)) + 0.02;
    if (this.player) {
      const p = this.player.phys;
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      this.r.headPos.set(p.x + fx * 1.6, p.y + 0.75, p.z + fz * 1.6);
      this.r.headDir.set(fx, -0.09, fz).normalize();
    }
    this.r.update(this.time, 1);
    if (this.state !== 'loading') this.audio.surface(0, 0, 0, this.r.rain * this.rainNoise, 0);
  }

  private updateTitle(actions: MenuAction[]) {
    // slow fly-over along the circuit
    this.flyOver();
    this.hud.title(this.time, this.input.lastDevice === 'gamepad', this.input.touch.enabled, this.anthem.playing);
    if (actions.includes('left')) cycleLang(-1);
    if (actions.includes('right')) cycleLang(1);
    if (actions.includes('confirm') || (actions.includes('pause') && this.input.lastDevice === 'gamepad')) {
      this.audio.start();
      this.audio.blip();
      this.stagePick = stageIndex();
      this.setState('stage');
    }
  }

  private previewTrack(i: number) {
    let t = this.previews.get(i);
    if (!t) this.previews.set(i, (t = i === stageIndex() ? this.track : new Track(STAGES[i])));
    return t;
  }

  private updateStage(actions: MenuAction[]) {
    this.flyOver();
    for (const a of actions) {
      if (a === 'left' || a === 'right' || a === 'up' || a === 'down') {
        this.stagePick = (this.stagePick + (a === 'left' || a === 'up' ? -1 : 1) + STAGES.length) % STAGES.length;
        this.audio.blip();
      }
      if (a === 'back') { this.setState('title'); return; }
      if (a === 'confirm') {
        this.audio.blip();
        this.selRow = 0;
        if (this.stagePick !== stageIndex()) this.loadStage(this.stagePick, 'select');
        else { this.setState('select'); this.buildRacers(); }
        return;
      }
    }
    this.hud.stageSelect(this.stagePick, this.previewTrack(this.stagePick), this.time);
  }

  /** Swap the whole world: track, scenery, minimap and the grid. */
  private async loadStage(i: number, next: State) {
    setStage(i);
    this.loadInfo = { step: TS().load.terrain, frac: 0 };
    this.setState('loading');
    this.worldRoot?.destroy();
    this.worldRoot = null;
    this.previews.clear();
    this.track = new Track();
    this.world = new World(this.track);
    const { root, steps } = this.world.build(this.app, this.tex, this.r.layers);
    this.worldRoot = root;
    this.hud.setTrack(this.track);
    this.r.rain = 0;
    await this.runSteps([...steps, ['cars', 1, () => this.buildRacers()]], false);
    this.setState(next);
  }

  private flyOver() {
    const n = this.track.count;
    const t = this.time * 6;
    const i = Math.floor(t) % n;
    const s = this.track.at(i), s2 = this.track.at(i + 30);
    this.r.camera.setPosition(s.x + s.rx * 12, s.y + 9 + Math.sin(this.time * 0.3) * 3, s.z + s.rz * 12);
    this.r.camera.lookAt(s2.x, s2.y + 2, s2.z);
    this.r.fov = 55;
  }

  private startNickEdit() {
    this.editingNick = true;
    this.input.typing = true;
    this.nickInput.value = this.nickname;
    this.nickInput.focus();
    this.nickInput.select();
  }

  private stopNickEdit() {
    if (!this.editingNick) return;
    this.editingNick = false;
    this.input.typing = false;
    this.nickname = this.nickname.trim();
    try { localStorage.setItem('yudrive.nick', this.nickname); } catch { /* private mode */ }
    this.nickInput.blur();
    this.refreshPlayerCar();
  }

  /** Typed nickname, or the default name of the language's country (MK = GOCE, RS = DRAGAN, ..., English = BUSH). */
  get playerName() {
    // English (YU plate) has no rival of its own: its default driver is BUSH
    return this.nickname.trim() || (AI_DRIVERS.find(([p]) => p === lang().plate)?.[1] ?? 'BUSH');
  }

  /** Play "Hej, Slaveni" with the radio paused, then bring the radio back; a second press stops it. */
  private toggleAnthem() {
    this.audio.start();
    const ctx = this.audio.ctx;
    if (!ctx) return;
    if (this.anthem.playing) {
      this.anthem.stop();
      if (this.radioBeforeAnthem) this.radio.play();
      this.radioBeforeAnthem = false;
      return;
    }
    this.radioBeforeAnthem = this.radio.playing;
    if (this.radio.playing) this.radio.pause();
    this.radio.toast('HEJ, SLAVENI');
    this.anthem.play(ctx, this.radio.volume, () => {
      if (this.radioBeforeAnthem && !this.radio.playing) this.radio.play();
      this.radioBeforeAnthem = false;
    });
  }

  private onTap(id: string) {
    const [kind, a, b] = id.split(':');
    const n = Number(a);
    const push = (x: MenuAction) => this.input.push(x);
    switch (kind) {
      case 'title': push('confirm'); break;
      case 'anthem': this.toggleAnthem(); break;
      case 'stage': this.stagePick = (this.stagePick + n + STAGES.length) % STAGES.length; this.audio.blip(); break;
      case 'stagego': push('confirm'); break;
      case 'stagebtn': push('confirm'); break;
      case 'startbtn': push('confirm'); break;
      case 'results': push('confirm'); break;
      case 'back': push('back'); break;
      case 'lang': setLang(n); this.audio.blip(); break;
      case 'pause': this.pauseSel = n; push('confirm'); break;
      case 'color': if (this.editingNick) break; this.selRow = 1; this.colorIdx = n; this.refreshPlayerCar(); this.audio.blip(); break;
      case 'row': {
        if (this.editingNick) { if (n !== 3) this.stopNickEdit(); else break; }
        const side = Number(b);
        this.selRow = n;
        if (n === 3 || n === 6) push('confirm');
        else if (side) push(side < 0 ? 'left' : 'right');
        else this.audio.blip();
        break;
      }
    }
  }

  private refreshPlayerCar() {
    const idx = this.racers.indexOf(this.player);
    const spec = CARS[this.carIdx];
    const fresh = this.makeRacer(spec, spec.colors[this.colorIdx % spec.colors.length], this.playerName, true);
    this.destroyRacer(this.player);
    this.player = fresh;
    this.racers[idx] = fresh;
    this.gridRacers();
  }

  private updateSelect(actions: MenuAction[]) {
    if (this.editingNick) {
      if (actions.includes('confirm') || actions.includes('back')) this.stopNickEdit();
    } else {
      for (const a of actions) {
        if (a === 'up') { this.selRow = (this.selRow + 6) % 7; this.audio.blip(); }
        if (a === 'down') { this.selRow = (this.selRow + 1) % 7; this.audio.blip(); }
        if (a === 'left' || a === 'right') {
          const d = a === 'left' ? -1 : 1;
          if (this.selRow === 0) { this.carIdx = (this.carIdx + d + CARS.length) % CARS.length; this.colorIdx = 0; this.buildRacers(); }
          if (this.selRow === 1) { this.colorIdx = (this.colorIdx + d + 4) % 4; this.refreshPlayerCar(); }
          if (this.selRow === 2) this.laps = clamp(this.laps + d, 1, 9);
          if (this.selRow === 4) { cyclePlate(d); this.refreshPlayerCar(); }
          if (this.selRow === 5) cycleLang(d);
          this.audio.blip();
        }
        if (a === 'confirm') {
          if (this.selRow === 3) this.startNickEdit();
          else if (this.selRow === 6 || this.selRow === 0) {
            this.audio.beep(false);
            this.setupRace();
            this.setState('countdown');
            return;
          } else if (this.selRow === 4) { cyclePlate(1); this.refreshPlayerCar(); }
          else if (this.selRow === 5) cycleLang(1);
          else this.selRow = Math.min(this.selRow + 1, 6);
        }
        if (a === 'back') { this.stagePick = stageIndex(); this.setState('stage'); return; }
      }
    }
    // orbit the player's car on the grid, slightly behind so the nickname shows
    const p = this.player.phys;
    const ang = p.yaw + Math.PI + Math.sin(this.time * 0.35) * 1.1;
    const dist = 5.2;
    this.r.camera.setPosition(p.x + Math.sin(ang) * dist, p.y + 1.6, p.z + Math.cos(ang) * dist);
    this.r.camera.lookAt(p.x, p.y + 0.7, p.z);
    this.r.fov = 50;
    this.hud.select(this.carIdx, this.colorIdx, this.selRow, this.laps, this.nickname, this.editingNick, this.time, this.playerName);
  }

  private updateCountdown(actions: MenuAction[], dt: number) {
    const remain = 3.6 - this.stateTime;
    const n = Math.ceil(remain - 0.6);
    if (n !== this.lastCount && n >= 0 && n <= 3) {
      this.lastCount = n;
      if (n > 0) this.audio.beep(false);
    }
    // engines idle / rev on the line
    const c = this.input.driving(dt, 0);
    const pp = this.player.phys;
    pp.rpm = lerp(pp.rpm, pp.spec.idle + c.throttle * pp.spec.redline * 0.7, dt * 6);
    this.audio.engine(pp.rpm, c.throttle, pp.spec.cylinders, true);
    this.updateCamera(dt, actions);
    for (const r of this.racers) this.syncVisual(r, dt);
    if (remain > 0.6) this.hud.countdown(n);
    if (remain <= 0.6) {
      this.audio.beep(true);
      this.setState('race');
      this.message = T().goMsg;
      this.messageT = 1;
    }
    this.drawRaceHud();
  }

  private updateRace(actions: MenuAction[], dt: number) {
    if (this.paused) { this.updatePause(actions); return; }
    if (actions.includes('pause')) { this.paused = true; this.pauseSel = 0; this.audio.silenceCars(); this.audio.blip(); return; }
    if (actions.includes('reset')) this.resetCar(this.player);
    if (actions.includes('camera')) { this.camMode = (this.camMode + 1) % 3; this.camNameT = 1.5; }

    this.raceTime += dt;
    const pc_ = this.input.driving(dt, Math.abs(this.player.phys.speed));
    // physics at fixed 120 Hz
    this.acc += dt;
    const views = this.racers.map((r) => ({ phys: r.phys, progress: r.progress }));
    let wallHit = 0, landHit = 0;
    while (this.acc >= DT) {
      this.acc -= DT;
      for (const r of this.racers) {
        let c: Controls;
        if (r.finish != null && r.isPlayer && !r.ai) c = { steer: 0, throttle: 0, brake: 0.3, handbrake: false };
        else if (r.ai) c = r.ai.drive(r.phys, this.track, views, DT);
        else c = pc_;
        r.phys.controls = c;
        r.phys.step(this.track, DT);
        if (r.isPlayer) { wallHit = Math.max(wallHit, r.phys.wallHit); landHit = Math.max(landHit, r.phys.landHit); }
      }
      const hit = this.collideCars();
      if (hit > 0) wallHit = Math.max(wallHit, hit);
    }
    if (wallHit > 1) { this.audio.impact(wallHit * 3); this.shake = Math.min(1, wallHit * 0.12); this.input.rumble(Math.min(1, wallHit * 0.15), 0.3, 160); }
    if (landHit > 2) { this.audio.impact(landHit * 2); this.shake = Math.min(1, landHit * 0.08); this.input.rumble(0.5, 0.2, 120); }

    this.updateProgress(dt);
    for (const r of this.racers) { this.syncVisual(r, dt); this.emitFx(r, dt); }
    this.updateCamera(dt, actions);
    this.updateAudio(pc_);

    // Arcade rubber band: keep the pack around the player. Cars behind get
    // extra power, grip and turbo; cars ahead ease off. Unfair on purpose.
    for (const r of this.racers) {
      if (!r.ai || r.isPlayer || r.finish != null) continue;
      const gap = r.progress - this.player.progress; // + = ahead of the player
      if (gap < 0) {
        const k = clamp(-gap / 100, 0, 1);
        r.ai.rubber = 1 + 0.14 * k;
        r.phys.powerMul = 1 + 0.7 * k;
        r.phys.gripMul = 1 + 0.12 * k;
        r.ai.chase = gap < -30;
      } else {
        const k = clamp((gap - 8) / 90, 0, 1);
        r.ai.rubber = 1 - 0.25 * k;
        r.phys.powerMul = 1 - 0.5 * k;
        r.phys.gripMul = 1;
        r.ai.chase = false;
      }
    }

    const done = this.racers.filter((r) => r.finish != null).length;
    if (this.player.finish != null && this.message !== T().finish) { this.message = T().finish; this.messageT = 3; }
    if (this.player.finish != null && (done === this.racers.length || this.raceTime - this.player.finish > 25)) this.finishRace();
    if (this.messageT > 0) this.messageT -= dt; else if (this.message && this.message !== T().finish) this.message = null;
    this.drawRaceHud();
  }

  private updatePause(actions: MenuAction[]) {
    const d = T(), oo = (b: boolean) => (b ? d.on : d.off);
    const lvl = (v: number) => `< ${Math.round(v * 10)} >`;
    const opts = [d.resume, d.restart, `${d.interlace}: ${oo(!!this.r.interlace)}`, `${d.scanlines}: ${oo(!!this.r.scanlines)}`, `${d.sound}: ${oo(!this.audio.muted)}`,
      `${d.music}: ${lvl(this.radio.volume)}`, `${d.sfx}: ${lvl(this.audio.sfx)}`, d.quit];
    const step = (k: number, dir: number) => {
      const v = (lv: number) => (Math.round(lv * 10) + dir + 11) % 11 / 10;
      if (k === 5) this.radio.setVolume(v(this.radio.volume));
      if (k === 6) { this.audio.setSfx(v(this.audio.sfx)); this.audio.blip(); }
    };
    for (const a of actions) {
      if (a === 'up') this.pauseSel = (this.pauseSel + opts.length - 1) % opts.length;
      if (a === 'down') this.pauseSel = (this.pauseSel + 1) % opts.length;
      if (a === 'pause' || a === 'back') { this.paused = false; return; }
      if ((a === 'left' || a === 'right') && (this.pauseSel === 5 || this.pauseSel === 6)) step(this.pauseSel, a === 'left' ? -1 : 1);
      if (a === 'confirm') {
        this.audio.blip();
        switch (this.pauseSel) {
          case 0: this.paused = false; return;
          case 1: this.paused = false; this.setupRace(); this.setState('countdown'); return;
          case 2: this.r.interlace = this.r.interlace ? 0 : 0.55; break;
          case 3: this.r.scanlines = this.r.scanlines ? 0 : 0.5; break;
          case 4: this.audio.setMuted(!this.audio.muted); break;
          case 5: case 6: step(this.pauseSel, 1); break;
          case 7: this.paused = false; this.setState('select'); this.buildRacers(); return;
        }
      }
    }
    this.drawRaceHud();
    this.hud.pause(this.pauseSel, opts);
  }

  private finishRace() {
    // anyone still running gets an estimated time from their current pace
    const L = this.track.length * this.laps;
    for (const r of this.racers) {
      if (r.finish == null) {
        const pace = Math.max(r.progress, 1) / this.raceTime;
        r.finish = this.raceTime + (L - r.progress) / Math.max(pace, 5);
      }
    }
    const sorted = [...this.racers].sort((a, b) => (a.finish ?? 1e9) - (b.finish ?? 1e9));
    // achievement plates (demo autopilot races do not count)
    this.freshPlates = this.autopilot ? [] : recordRace(stage().id, sorted[0] === this.player, CARS[this.carIdx].id);
    if (this.freshPlates.length) this.audio.beep(true);
    this.results = sorted.map((r) => ({ name: `${r.plate} ${r.name.toUpperCase()}`, car: r.spec.name, isPlayer: r.isPlayer, time: r.finish, best: r.best, color: r.color }));
    this.setState('results');
    this.audio.silenceCars();
  }

  private updateResults(actions: MenuAction[], dt: number) {
    for (const r of this.racers) this.syncVisual(r, dt);
    this.updateCamera(dt, actions);
    this.hud.results(this.results, this.time, this.freshPlates);
    if (actions.includes('confirm')) { this.setupRace(); this.setState('countdown'); }
    else if (actions.includes('back')) { this.setState('select'); this.buildRacers(); }
  }

  // ------------------------------------------------------------- simulation
  private collideCars() {
    let playerHit = 0;
    const rs = this.racers;
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const A = rs[i].phys, B = rs[j].phys;
        const dx0 = B.x - A.x, dz0 = B.z - A.z;
        if (dx0 * dx0 + dz0 * dz0 > 49) continue;
        if (Math.abs(A.y - B.y) > 2) continue;
        for (const oa of [-1, 1])
          for (const ob of [-1, 1]) {
            const la = A.spec.shape.L * 0.27, lb = B.spec.shape.L * 0.27;
            const ax = A.x + Math.sin(A.yaw) * la * oa, az = A.z + Math.cos(A.yaw) * la * oa;
            const bx = B.x + Math.sin(B.yaw) * lb * ob, bz = B.z + Math.cos(B.yaw) * lb * ob;
            const ra = A.spec.shape.W * 0.5 + 0.05, rb = B.spec.shape.W * 0.5 + 0.05;
            let dx = bx - ax, dz = bz - az;
            const d = Math.hypot(dx, dz);
            const pen = ra + rb - d;
            if (pen <= 0 || d < 1e-4) continue;
            dx /= d; dz /= d;
            const ma = A.spec.mass, mb = B.spec.mass;
            const wa = mb / (ma + mb), wb = ma / (ma + mb);
            A.x -= dx * pen * wa; A.z -= dz * pen * wa;
            B.x += dx * pen * wb; B.z += dz * pen * wb;
            const vrel = (B.vx - A.vx) * dx + (B.vz - A.vz) * dz;
            if (vrel < 0) {
              const jimp = (-(1 + 0.3) * vrel) / (1 / ma + 1 / mb);
              A.vx -= (jimp * dx) / ma; A.vz -= (jimp * dz) / ma;
              B.vx += (jimp * dx) / mb; B.vz += (jimp * dz) / mb;
              // contact off-centre spins the cars a little
              const IA = ma * 1.6, IB = mb * 1.6;
              const raX = ax - A.x, raZ = az - A.z, rbX = bx - B.x, rbZ = bz - B.z;
              const tA = raZ * (-jimp * dx) - raX * (-jimp * dz);
              const tB = rbZ * (jimp * dx) - rbX * (jimp * dz);
              A.yawRate -= (tA / IA) * 0.5;
              B.yawRate -= (tB / IB) * 0.5;
              if (rs[i].isPlayer || rs[j].isPlayer) playerHit = Math.max(playerHit, -vrel);
            }
          }
      }
    return playerHit;
  }

  private updateProgress(dt: number) {
    const n = this.track.count, step = this.track.length / n, L = this.track.length;
    for (const r of this.racers) {
      const p = r.phys;
      const prev = (r as Racer & { _idx?: number })._idx ?? p.trackIdx;
      let d = p.trackIdx - prev;
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      r.progress += d * step;
      (r as Racer & { _idx?: number })._idx = p.trackIdx;
      const lap = Math.floor(r.progress / L);
      if (lap > r.maxLap && r.progress > 0) {
        if (lap >= 1) {
          const lt = this.raceTime - r.lapStart;
          r.last = lt;
          if (r.best == null || lt < r.best) r.best = lt;
          if (r.isPlayer && lap < this.laps) { this.message = lap === this.laps - 1 ? T().finalLap : `${T().lap} ${lap + 1}`; this.messageT = 2; }
        }
        r.maxLap = lap;
        r.lapStart = this.raceTime;
        if (lap >= this.laps && r.finish == null) r.finish = this.raceTime;
      }
      // wrong-way detection (player)
      const s = this.track.at(p.trackIdx);
      const along = p.vx * s.tx + p.vz * s.tz;
      r.wrongTime = along < -3 ? r.wrongTime + dt : 0;
    }
  }

  private resetCar(r: Racer) {
    const p = r.phys;
    p.place(this.track, p.trackIdx, clamp(p.lat, -3, 3));
    (r as Racer & { _idx?: number })._idx = p.trackIdx;
  }

  private syncVisual(r: Racer, dt: number) {
    const p = r.phys;
    r.root.setPosition(p.x, p.y, p.z);
    r.root.setEulerAngles(0, (p.yaw * 180) / Math.PI, 0);
    const k = Math.min(1, dt * 8);
    const targetPitch = -(p.pitch + p.axSmooth * 0.006);
    const targetRoll = -Math.atan(p.bankSlope) - p.aySmooth * 0.011 * p.spec.roll;
    r.bodyPitch = lerp(r.bodyPitch, targetPitch, k);
    r.bodyRoll = lerp(r.bodyRoll, targetRoll, k);
    r.bounce = lerp(r.bounce, p.airborne ? 0.05 : Math.sin(this.time * 31 + p.x) * 0.012 * clamp(Math.abs(p.speed) / 30, 0, 1) * (p.onGravel > 0.5 ? 2.5 : 1), k);
    r.body.setLocalPosition(0, r.bounce, 0);
    r.body.setLocalEulerAngles((r.bodyPitch * 180) / Math.PI, 0, (r.bodyRoll * 180) / Math.PI);
    const spin = ((p.wheelSpin * 180) / Math.PI) % 360;
    r.wheels.forEach((w, i) => {
      w.setLocalEulerAngles(spin, 0, 0);
      r.pivots[i].setLocalEulerAngles(0, i < 2 ? (-p.steerAngle * 180) / Math.PI : 0, 0);
    });
    // canopy light on the car: sun patches pass over the bodywork
    r.shade = lerp(r.shade, sunlightAt(p.x, p.z), Math.min(1, dt * 5));
    r.mat.setParameter('u_shade', r.shade);
    r.mat.setParameter('u_brake', p.controls.brake > 0.1 ? 1 : 0);
  }

  private emitFx(r: Racer, dt: number) {
    const p = r.phys;
    const sp = Math.abs(p.speed);
    if (p.boosting) {
      // turbo: exhaust flames + blue-grey smoke from the tail pipe
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), back = p.spec.shape.L * 0.5 + 0.1;
      const ex = p.x - fx * back - fz * 0.3, ez = p.z - fz * back + fx * 0.3;
      for (let k = 0; k < 2; k++) {
        const hot = Math.random() < 0.6;
        this.particles.emit(ex, p.y + 0.28, ez, p.vx * 0.7 - fx * 3, 0.3, p.vz * 0.7 - fz * 3, hot ? 0.35 : 0.6, hot ? 0.12 : 0.5, hot ? 0.6 : 1.8,
          hot ? [1.0, 0.55 + Math.random() * 0.3, 0.15, 0.9] : [0.45, 0.48, 0.55, 0.35]);
      }
    }
    if (sp < 3 || p.airborne) return;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const rearX = p.x - fx * p.spec.wheelbase * 0.5, rearZ = p.z - fz * p.spec.wheelbase * 0.5;
    const rate = (p.onGravel > 0.5 ? 40 : 0) + (p.wet > 0.3 ? 30 * clamp(sp / 25, 0, 1) : 0) + (p.skid > 0.3 && p.wet < 0.3 ? 30 * p.skid : 0);
    let count = rate * dt;
    while (count > 0) {
      if (Math.random() > count) break;
      count -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      const ox = -fz * side * p.spec.track * 0.5, oz = fx * side * p.spec.track * 0.5;
      const jitter = () => (Math.random() - 0.5) * 1.2;
      const snowy = p.wet > 0.3 && stage().weather === 'snow';
      if (snowy) {
        // powder snow kicked up by the tyres
        this.particles.emit(rearX + ox, p.y + 0.25, rearZ + oz, p.vx * 0.25 + jitter(), 0.9 + Math.random() * 0.8, p.vz * 0.25 + jitter(), 0.9, 0.3, 1.5, [0.95, 0.97, 1.0, 0.45]);
      } else if (p.onGravel > 0.5) {
        this.particles.emit(rearX + ox, p.y + 0.3, rearZ + oz, -p.vx * 0.15 + jitter(), 1 + Math.random(), -p.vz * 0.15 + jitter(), 1.4, 0.5, 1.6, [0.62, 0.55, 0.42, 0.55]);
      } else if (p.wet > 0.3) {
        this.particles.emit(rearX + ox, p.y + 0.2, rearZ + oz, p.vx * 0.3 + jitter(), 1.2 + Math.random() * 0.8, p.vz * 0.3 + jitter(), 0.6, 0.25, 1.4, [0.78, 0.8, 0.84, 0.4]);
      } else {
        this.particles.emit(rearX + ox, p.y + 0.25, rearZ + oz, jitter() * 0.5, 0.6, jitter() * 0.5, 1.2, 0.4, 1.2, [0.85, 0.85, 0.85, 0.35]);
      }
    }
  }

  private updateCamera(dt: number, _actions: MenuAction[]) {
    const p = this.player.phys;
    const cam = this.r.camera;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    // chase camera trails the velocity direction a bit when sliding
    const sp = Math.hypot(p.vx, p.vz);
    let dx = fx, dz = fz;
    if (sp > 4) {
      const vx = p.vx / sp, vz = p.vz / sp;
      dx = lerp(fx, vx, 0.35); dz = lerp(fz, vz, 0.35);
      const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    }
    let pos: pc.Vec3, look: pc.Vec3;
    if (this.orbit) {
      // debug showroom camera: orbit a car (window.game.orbit = {i, a, d, h})
      const o = this.orbit, q = this.racers[o.i % this.racers.length].phys;
      const yaw = q.yaw + o.a;
      cam.setPosition(q.x + Math.sin(yaw) * o.d, q.y + o.h, q.z + Math.cos(yaw) * o.d);
      cam.lookAt(new pc.Vec3(q.x, q.y + 0.7, q.z));
      this.r.fov = 40;
      return;
    }
    if (this.camMode === 2) {
      pos = new pc.Vec3(p.x + fx * 0.3, p.y + 1.05, p.z + fz * 0.3);
      look = new pc.Vec3(p.x + fx * 20, p.y + 0.9 + Math.tan(-p.pitch) * -20, p.z + fz * 20);
      cam.setPosition(pos);
      cam.lookAt(look);
      this.camInit = false;
    } else {
      // Heading and height are smoothed, the distance is not: the car stays
      // locked in frame at any speed instead of drifting away.
      const far = this.camMode === 1;
      const back = far ? 7.5 : 4.9, up = far ? 2.6 : 1.55;
      const targetYaw = Math.atan2(dx, dz);
      if (!this.camInit) { this.camYaw = targetYaw; this.camHeight = p.y; this.camInit = true; }
      let dyaw = targetYaw - this.camYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      this.camYaw += dyaw * (1 - Math.exp(-dt * 6));
      this.camHeight = lerp(this.camHeight, p.y, 1 - Math.exp(-dt * 8));
      const cx = Math.sin(this.camYaw), cz = Math.cos(this.camYaw);
      pos = new pc.Vec3(p.x - cx * back, this.camHeight + up, p.z - cz * back);
      look = new pc.Vec3(p.x + cx * 3.5, this.camHeight + 0.75, p.z + cz * 3.5);
      const ground = this.world.heightAt(pos.x, pos.z) + 0.7;
      if (pos.y < ground) pos.y = ground;
      this.camPos.copy(pos);
      this.camLook.copy(look);
      const s = this.shake;
      const shakeV = new pc.Vec3((Math.random() - 0.5) * s * 0.3, (Math.random() - 0.5) * s * 0.3, (Math.random() - 0.5) * s * 0.3);
      // gravel rumble
      const rumble = p.onGravel * clamp(sp / 30, 0, 1) * 0.03;
      shakeV.y += (Math.random() - 0.5) * rumble;
      cam.setPosition(this.camPos.x + shakeV.x, this.camPos.y + shakeV.y, this.camPos.z + shakeV.z);
      cam.lookAt(this.camLook);
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);
    this.r.fov = lerp(this.r.fov, 58 + clamp(sp, 0, 50) * 0.22 + (p.boosting ? 7 : 0), Math.min(1, dt * 3));
    if (this.camNameT > 0) this.camNameT -= dt;
  }

  private updateAudio(c: Controls) {
    const p = this.player.phys;
    this.audio.engine(p.rpm, p.reversing ? c.brake : c.throttle, p.spec.cylinders, true);
    this.audio.surface(p.skid, p.onGravel, Math.abs(p.speed), this.r.rain * this.rainNoise, p.wet);
    // three nearest rivals
    const cam = this.r.camera;
    const cp = cam.getPosition(), right = cam.right;
    const list = this.racers
      .filter((r) => !r.isPlayer)
      .map((r) => {
        const dx = r.phys.x - cp.x, dz = r.phys.z - cp.z;
        const d = Math.hypot(dx, dz);
        return { rpm: r.phys.rpm, dist: d, pan: (dx * right.x + dz * right.z) / Math.max(d, 1), cyl: r.spec.cylinders };
      })
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3);
    this.audio.rivalEngines(list);
  }

  private drawRaceHud() {
    const p = this.player;
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finish != null && b.finish != null) return a.finish - b.finish;
      if (a.finish != null) return -1;
      if (b.finish != null) return 1;
      return b.progress - a.progress;
    });
    const pos = sorted.indexOf(p) + 1;
    const camNames = T().cams;
    this.hud.race({
      pos, total: this.racers.length, lap: clamp(p.maxLap + 1, 1, this.laps), laps: this.laps,
      time: this.raceTime, lapTime: this.state === 'race' && p.finish == null ? this.raceTime - p.lapStart : 0, best: p.best, last: p.last,
      turbo: p.phys.turbo, boosting: p.phys.boosting, trip: this.r.trip,
      kmh: p.phys.speedKmh, rpm: p.phys.rpm, redline: p.spec.redline, gear: p.phys.gear, reversing: p.phys.reversing,
      cars: this.racers.map((r) => ({ x: r.phys.x, z: r.phys.z, color: r.color, player: r.isPlayer })),
      wrongWay: p.wrongTime > 1.2, wet: this.r.rain, snow: stage().weather === 'snow',
      message: this.message, messageT: this.messageT,
      camName: this.camNameT > 0 ? camNames[this.camMode] : null,
    });
  }
}

new Game();
