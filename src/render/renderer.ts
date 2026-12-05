import * as pc from 'playcanvas';
import { postMaterial } from './materials';
import { SUN_DIR, WorldLayers } from '../world/world';
import { clamp, lerp } from '../util';

/** Internal lines on a landscape screen; portrait screens keep the same pixel budget. */
export const INTERNAL_H = 540;
const BUDGET = 960 * 540;
const REFL_RATIO = 150 / 540;

/**
 * PS2-ish pipeline:
 *   reflection camera (mirrored, 112 lines) -> reflRT
 *   main camera (448 lines, ping-pong A/B for interlace)  -> rt[cur]
 *   post camera: full-screen quad -> canvas (nearest upscale, fields, dither)
 */
export class Renderer {
  app: pc.AppBase;
  device: pc.GraphicsDevice;
  layers: WorldLayers & { post: pc.Layer };
  camera!: pc.Entity;
  private reflCam!: pc.Entity;
  private postCam!: pc.Entity;
  private rts: pc.RenderTarget[] = [];
  private reflRT!: pc.RenderTarget;
  private post!: pc.ShaderMaterial;
  private frame = 0;
  internalW = 640;
  internalH = INTERNAL_H;
  aspect = 16 / 9;
  /** Gameplay FOV (vertical at 1:1 or wider); widened automatically on portrait screens. */
  fov = 60;
  interlace = 0.55;
  scanlines = 0.5;
  fade = 1;
  // weather state (0 = dry sun, 1 = full rain)
  rain = 0;
  planeY = -9999;
  reflOn = false;
  sky!: pc.Entity;

  constructor(app: pc.AppBase) {
    this.app = app;
    this.device = app.graphicsDevice;
    const mk = (name: string) => {
      const l = new pc.Layer({ name });
      app.scene.layers.push(l);
      return l;
    };
    this.layers = { world: mk('PS2World'), wet: mk('PS2Wet'), fx: mk('PS2FX'), post: mk('PS2Post') };
    this.setupCameras();
    this.setupPost();
    this.resize();
  }

  private makeRT(w: number, h: number, name: string) {
    const tex = new pc.Texture(this.device, {
      name, width: w, height: h, format: pc.PIXELFORMAT_RGBA8, mipmaps: false,
      minFilter: pc.FILTER_NEAREST, magFilter: pc.FILTER_NEAREST,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    return new pc.RenderTarget({ name, colorBuffer: tex, depth: true });
  }

  private setupCameras() {
    const L = this.layers;
    this.camera = new pc.Entity('mainCam');
    this.camera.addComponent('camera', {
      clearColor: new pc.Color(0.6, 0.7, 0.8, 0),
      fov: 60, nearClip: 0.3, farClip: 6000,
      layers: [L.world.id, L.wet.id, L.fx.id],
      priority: 0,
      aspectRatioMode: pc.ASPECT_MANUAL,
    });
    this.camera.camera!.gammaCorrection = pc.GAMMA_NONE;
    this.camera.camera!.toneMapping = pc.TONEMAP_LINEAR;
    this.app.root.addChild(this.camera);

    this.reflCam = new pc.Entity('reflCam');
    this.reflCam.addComponent('camera', {
      clearColor: new pc.Color(0.6, 0.7, 0.8, 0),
      fov: 60, nearClip: 0.3, farClip: 1200,
      layers: [L.world.id],
      priority: -1,
      aspectRatioMode: pc.ASPECT_MANUAL,
    });
    this.reflCam.camera!.gammaCorrection = pc.GAMMA_NONE;
    this.reflCam.camera!.toneMapping = pc.TONEMAP_LINEAR;
    this.app.root.addChild(this.reflCam);

    this.postCam = new pc.Entity('postCam');
    this.postCam.addComponent('camera', {
      clearColor: new pc.Color(0, 0, 0, 1),
      layers: [L.post.id],
      priority: 10,
    });
    this.postCam.camera!.gammaCorrection = pc.GAMMA_NONE;
    this.postCam.camera!.toneMapping = pc.TONEMAP_LINEAR;
    this.app.root.addChild(this.postCam);
  }

  private setupPost() {
    const mesh = new pc.Mesh(this.device);
    mesh.setPositions(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]));
    mesh.setIndices(new Uint16Array([0, 1, 2, 0, 2, 3]));
    mesh.update();
    this.post = postMaterial();
    const mi = new pc.MeshInstance(mesh, this.post);
    mi.cull = false;
    const e = new pc.Entity('postQuad');
    e.addComponent('render', { meshInstances: [mi], layers: [this.layers.post.id] });
    this.app.root.addChild(e);
  }

  resize() {
    const cw = this.device.width, ch = this.device.height;
    // portrait phones included: never stretch, keep the real screen shape
    const aspect = clamp(cw / Math.max(ch, 1), 0.35, 2.4);
    this.aspect = aspect;
    const h = aspect >= 1 ? INTERNAL_H : Math.round(Math.sqrt(BUDGET / aspect) / 2) * 2;
    const w = Math.round((h * aspect) / 2) * 2;
    if (w === this.internalW && h === this.internalH && this.rts.length) return;
    this.internalW = w;
    this.internalH = h;
    for (const rt of this.rts) { rt.colorBuffer?.destroy(); rt.destroy(); }
    this.reflRT?.colorBuffer?.destroy();
    this.reflRT?.destroy();
    this.rts = [this.makeRT(w, h, 'fieldA'), this.makeRT(w, h, 'fieldB')];
    const rh = Math.round(h * REFL_RATIO);
    this.reflRT = this.makeRT(Math.max(2, Math.round(rh * aspect)), rh, 'reflection');
    this.camera.camera!.aspectRatio = w / h;
    this.reflCam.camera!.aspectRatio = w / h;
    this.reflCam.camera!.renderTarget = this.reflRT;
    // clear both fields to avoid garbage on the first frames
    this.camera.camera!.renderTarget = this.rts[0];
  }

  /** Per-frame globals + camera bookkeeping. Call after the gameplay camera is placed. */
  update(time: number, sunAmount: number) {
    this.frame++;
    const cur = this.frame & 1;
    const curRT = this.rts[cur], prevRT = this.rts[cur ^ 1];
    this.camera.camera!.renderTarget = curRT;
    this.post.setParameter('u_cur', curRT.colorBuffer!);
    this.post.setParameter('u_prev', prevRT.colorBuffer!);
    this.post.setParameter('u_res', [this.internalW, this.internalH]);
    // portrait: keep roughly the landscape horizontal view instead of a keyhole
    const vfov = this.aspect >= 1 ? this.fov
      : Math.min(95, (2 * Math.atan(Math.tan((this.fov * Math.PI) / 360) * 0.85 / this.aspect) * 180) / Math.PI);
    this.camera.camera!.fov = Math.max(this.fov, vfov);
    this.post.setParameter('u_field', cur);
    this.post.setParameter('u_interlace', this.interlace);
    this.post.setParameter('u_scanlines', this.scanlines);
    this.post.setParameter('u_fade', this.fade);

    const r = this.rain;
    const scope = this.device.scope;
    const fogDry = [0.68, 0.74, 0.8], fogWet = [0.43, 0.46, 0.5];
    const fog = fogDry.map((v, i) => lerp(v, fogWet[i], r));
    scope.resolve('u_fogColor').setValue(fog);
    scope.resolve('u_fogDensity').setValue(lerp(1 / 1700, 1 / 230, r));
    scope.resolve('u_ambientTint').setValue([lerp(1.0, 0.72, r), lerp(1.0, 0.76, r), lerp(1.0, 0.82, r)]);
    scope.resolve('u_time').setValue(time);
    scope.resolve('u_rain').setValue(r);
    scope.resolve('u_sunDir').setValue([SUN_DIR.x, SUN_DIR.y, SUN_DIR.z]);
    scope.resolve('u_sunAmount').setValue(sunAmount * (1 - r));
    scope.resolve('u_reflTex').setValue(this.reflRT.colorBuffer);
    scope.resolve('u_screenSize').setValue([this.internalW, this.internalH]);
    this.camera.camera!.clearColor = new pc.Color(fog[0], fog[1], fog[2], 0);
    this.reflCam.camera!.clearColor = new pc.Color(fog[0], fog[1], fog[2], 0);

    // Mirror camera about the horizontal plane through the road near the player.
    const cam = this.camera;
    const reflActive = this.reflOn && r > 0.02;
    this.reflCam.enabled = reflActive;
    scope.resolve('u_reflStrength').setValue(reflActive ? 1 : 0);
    scope.resolve('u_planeY').setValue(reflActive ? this.planeY : -9999);
    if (reflActive) {
      const p = cam.getPosition();
      const fwd = cam.forward;
      const rp = new pc.Vec3(p.x, 2 * this.planeY - p.y, p.z);
      this.reflCam.setPosition(rp);
      this.reflCam.lookAt(new pc.Vec3(rp.x + fwd.x, rp.y - fwd.y, rp.z + fwd.z), pc.Vec3.UP);
      this.reflCam.camera!.fov = cam.camera!.fov;
    }

    // sun position on screen for the god-ray pass
    const sunWorld = new pc.Vec3().copy(cam.getPosition()).add(new pc.Vec3().copy(SUN_DIR).mulScalar(1000));
    const vp = new pc.Mat4().mul2(cam.camera!.projectionMatrix, cam.camera!.viewMatrix);
    const v = new pc.Vec4(sunWorld.x, sunWorld.y, sunWorld.z, 1);
    vp.transformVec4(v, v);
    let strength = 0;
    let sx = 0.5, sy = 0.5;
    if (v.w > 0) {
      sx = (v.x / v.w) * 0.5 + 0.5;
      sy = (v.y / v.w) * 0.5 + 0.5;
      const off = Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5));
      strength = (1 - clamp((off - 0.5) / 0.6, 0, 1)) * sunAmount * (1 - r);
    }
    this.post.setParameter('u_sunScreen', [sx, sy, strength]);
  }
}
