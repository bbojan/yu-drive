// All GLSL lives here. The engine's GLSL1 -> GLSL3 compatibility defines let us
// write attribute / varying / gl_FragColor / texture2D style code.
//
// Global uniforms (set once per frame through device.scope in Renderer):
//   u_fogColor, u_fogDensity, u_ambientTint, u_planeY, u_time, u_rain,
//   u_reflTex, u_puddleTex, u_screenSize, u_reflStrength, u_sunDir, u_sunAmount
//
// Alpha written to the colour target is a "sky mask" (1 = open sky) which the
// post pass uses for screen-space god rays.

// Player headlights at night: a cone of light thrown onto everything in front.
const HEAD = /* glsl */ `
uniform vec3 u_headPos;
uniform vec3 u_headDir;
uniform float u_night;
float headLight(vec3 p) {
  if (u_night < 0.01) return 0.0;
  vec3 d = p - u_headPos;
  float dist = length(d);
  float cone = smoothstep(0.78, 0.96, dot(d / max(dist, 0.001), u_headDir));
  return u_night * cone * 1.05 * (1.0 - smoothstep(5.0, 55.0, dist));
}
`;

// Y-U easter egg: 0..1 while the "trip" runs (see main.ts), u_tripT is its clock.
const TRIP_VS = /* glsl */ `
uniform float u_trip;
uniform float u_tripT;
vec3 tripWarp(vec3 p, vec3 cam) {
  if (u_trip < 0.001) return p;
  float t = u_tripT;
  // waves grow with distance so the road under the car stays put
  float far = smoothstep(12.0, 70.0, distance(p.xz, cam.xz));
  float a = u_trip * far;
  p.y += a * (sin(p.x * 0.11 + t * 2.3) * cos(p.z * 0.09 - t * 1.9) * 1.1 + sin(distance(p.xz, cam.xz) * 0.12 - t * 3.0) * 0.6);
  p.x += a * sin(p.z * 0.07 + p.y * 0.2 + t * 1.3) * 0.6;
  p.z += a * cos(p.x * 0.06 - t * 1.1) * 0.6;
  return p;
}
`;

const FOG = /* glsl */ `
uniform vec3 u_fogColor;
uniform float u_fogDensity;
uniform float u_trip;
uniform float u_tripT;
vec3 tripHue(float h) {
  return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
}
/** Texture coordinates that swim during the trip. */
vec2 tripUv(vec2 uv, vec3 p) {
  if (u_trip < 0.001) return uv;
  return uv + u_trip * 0.04 * vec2(sin(p.y * 0.7 + p.z * 0.21 + u_tripT * 3.1), cos(p.x * 0.5 - p.y * 0.3 - u_tripT * 2.6));
}
vec3 applyFog(vec3 c, float dist) {
  if (u_trip > 0.001) {
    // rainbow rings rolling out from the camera, keeping the scene's light and shade
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    vec3 r = tripHue(fract(dist * 0.012 - u_tripT * 0.4 + l * 0.9));
    c = mix(c, r * (0.3 + l * 1.6), u_trip * 0.4);
  }
  float f = 1.0 - exp(-pow(dist * u_fogDensity, 1.6));
  return mix(c, u_fogColor, clamp(f, 0.0, 1.0));
}
`;

export const worldVS = /* glsl */ `
attribute vec3 aPosition;
attribute vec2 aUv;
attribute vec4 aColor;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
uniform vec3 view_position;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vWorld;
${TRIP_VS}
void main(void) {
  vec4 wp = matrix_model * vec4(aPosition, 1.0);
  wp.xyz = tripWarp(wp.xyz, view_position);
  vWorld = wp.xyz;
  vUv = aUv;
  vColor = aColor;
  gl_Position = matrix_viewProjection * wp;
}
`;

export const worldFS = /* glsl */ `
uniform sampler2D u_tex;
uniform float u_alphaTest;
uniform vec3 u_ambientTint;
uniform float u_planeY;
uniform float u_snow;      // 1 on snow stages: weather-zone surfaces turn white
uniform float u_emit;      // 1 = self-lit (lamps, lit windows): ignores the ambient
uniform vec3 view_position;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vWorld;
${FOG}
${HEAD}
void main(void) {
  // Reflection pass: the mirrored camera sits below the water plane; drop
  // anything that is itself below the plane so it does not show up mirrored.
  if (view_position.y < u_planeY && vWorld.y < u_planeY - 0.25) discard;
  vec4 t = texture2D(u_tex, tripUv(vUv, vWorld));
  if (t.a < u_alphaTest) discard;
  vec3 alb = t.rgb * vColor.rgb * 2.0;
  vec3 c = alb * u_ambientTint;
  // wet surfaces darken; on snow stages they whiten instead
  c *= 1.0 - vColor.a * 0.35 * (1.0 - u_snow);
  float lum = dot(t.rgb, vec3(0.33));
  c = mix(c, vec3(0.86, 0.9, 0.97) * u_ambientTint * (0.75 + lum * 0.5), clamp(vColor.a * u_snow * 0.8, 0.0, 1.0));
  c += t.rgb * vec3(1.0, 0.95, 0.82) * headLight(vWorld);
  c = mix(c, alb, u_emit);
  c = applyFog(c, distance(vWorld, view_position));
  gl_FragColor = vec4(c, 0.0);
}
`;

/** Road surface: world shader plus planar mirror reflections on wet areas. */
export const roadFS = /* glsl */ `
uniform sampler2D u_tex;
uniform sampler2D u_reflTex;
uniform sampler2D u_puddleTex;
uniform vec2 u_screenSize;
uniform vec3 u_ambientTint;
uniform float u_reflStrength;
uniform float u_time;
uniform float u_snow;
uniform vec3 view_position;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vWorld;
${FOG}
${HEAD}
void main(void) {
  vec4 t = texture2D(u_tex, tripUv(vUv, vWorld));
  float snow = vColor.a * u_snow;
  float wet = vColor.a * (1.0 - u_snow);
  vec3 c = t.rgb * vColor.rgb * 2.0 * u_ambientTint;
  float puddle = texture2D(u_puddleTex, vWorld.xz * 0.045).r;
  float pud = smoothstep(0.52, 0.6, puddle) * wet;
  c *= 1.0 - wet * 0.45 - pud * 0.25;
  if (wet > 0.01) {
    vec3 v = normalize(vWorld - view_position);
    float fres = 0.25 + 0.75 * pow(1.0 - abs(v.y), 4.0);
    // rain ripples wobble the mirrored image (in whole texels of the low-res target)
    vec2 rip = (texture2D(u_puddleTex, vWorld.xz * 0.35 + vec2(u_time * 0.7, u_time * 0.53)).gb - 0.5) * 0.018;
    vec2 suv = gl_FragCoord.xy / u_screenSize;
    vec3 r = texture2D(u_reflTex, vec2(suv.x, 1.0 - suv.y) + rip * (0.3 + pud)).rgb;
    float amt = (0.22 * wet + 0.7 * pud) * fres * u_reflStrength;
    c = mix(c, r, clamp(amt, 0.0, 0.92));
  }
  if (snow > 0.01) {
    // packed snow with two darker wheel tracks per lane
    float x = vUv.x;
    float tr = 0.0;
    tr = max(tr, 1.0 - smoothstep(0.015, 0.045, abs(x - 0.18)));
    tr = max(tr, 1.0 - smoothstep(0.015, 0.045, abs(x - 0.34)));
    tr = max(tr, 1.0 - smoothstep(0.015, 0.045, abs(x - 0.66)));
    tr = max(tr, 1.0 - smoothstep(0.015, 0.045, abs(x - 0.82)));
    float n = texture2D(u_puddleTex, vWorld.xz * 0.08).r;
    vec3 sn = vec3(0.84, 0.88, 0.95) * u_ambientTint * (0.85 + n * 0.25);
    c = mix(c, sn, snow * (0.92 - tr * 0.55));
  }
  c += t.rgb * vColor.rgb * 2.0 * vec3(1.0, 0.95, 0.82) * headLight(vWorld);
  c = applyFog(c, distance(vWorld, view_position));
  gl_FragColor = vec4(c, 0.0);
}
`;

export const carVS = /* glsl */ `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec4 aColor;
uniform mat4 matrix_model;
uniform mat3 matrix_normal;
uniform mat4 matrix_viewProjection;
varying vec4 vColor;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vObj;
varying vec3 vObjN;
uniform vec3 view_position;
${TRIP_VS}
void main(void) {
  vec4 wp = matrix_model * vec4(aPosition, 1.0);
  wp.xyz = tripWarp(wp.xyz, view_position);
  vWorld = wp.xyz;
  vNormal = normalize(matrix_normal * aNormal);
  vColor = aColor;
  vObj = aPosition;
  vObjN = aNormal;
  gl_Position = matrix_viewProjection * wp;
}
`;

export const carFS = /* glsl */ `
uniform vec3 u_paint;
uniform float u_shade;     // 0 = deep forest shadow, 1 = full sun
uniform float u_brake;
uniform vec3 u_sunDir;     // direction TO the sun
uniform vec3 u_ambientTint;
uniform float u_planeY;
uniform float u_rain;
uniform vec3 u_sunColor;
uniform vec3 view_position;
uniform sampler2D u_atlas;
varying vec4 vColor;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vObj;
varying vec3 vObjN;
${FOG}
${HEAD}
// atlas layout (see carModel.ts): side / front|rear / top views in metres
vec4 atlasSample(vec3 p, vec3 n) {
  vec3 an = abs(n);
  vec2 uv;
  if (an.x >= an.y && an.x >= an.z * 0.8) {
    uv = vec2((p.z + 2.15) / 4.3, p.y / 1.65 * 0.375);
  } else if (an.z >= an.y) {
    uv = vec2((p.x + 0.9) / 1.8 * 0.5 + (n.z < 0.0 ? 0.5 : 0.0), 0.375 + p.y / 1.65 * 0.375);
  } else {
    uv = vec2((p.z + 2.15) / 4.3, 0.75 + (p.x + 0.9) / 1.8 * 0.25);
  }
  return texture2D(u_atlas, uv);
}
void main(void) {
  if (view_position.y < u_planeY && vWorld.y < u_planeY - 0.25) discard;
  float a = vColor.a;
  vec3 n = normalize(vNormal);
  vec3 base = vColor.rgb;
  bool paint = a > 0.9;
  bool lamp = a > 0.35 && a < 0.65;
  bool glass = a > 0.15 && a < 0.35;
  if (a > 0.7 && a < 0.9) {
    vec4 t = atlasSample(vObj, normalize(vObjN));
    base = t.rgb;
    paint = t.a > 0.85;
    glass = t.a > 0.5 && t.a <= 0.85;
  }
  if (paint) base *= u_paint;
  vec3 c;
  if (lamp) {
    // rear lamps glow when braking
    c = base * (0.6 + u_brake * 1.6 + u_night * 1.6);
  } else {
    float ndl = max(dot(n, u_sunDir), 0.0);
    vec3 amb = mix(vec3(0.5, 0.5, 0.5), vec3(0.56, 0.58, 0.62), n.y * 0.5 + 0.5);
    vec3 lit = amb + u_sunColor * ndl * mix(0.15, 0.95, u_shade) * (1.0 - u_rain * 0.6);
    c = base * lit;
    if (paint || glass) {
      vec3 v = normalize(view_position - vWorld);
      vec3 h = normalize(v + u_sunDir);
      float spec = pow(max(dot(n, h), 0.0), glass ? 60.0 : 28.0) * u_shade * (1.0 - u_rain * 0.7);
      float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
      float up = reflect(-v, n).y;
      // sky above, the car's own darkened colour below (no grey two-tone)
      vec3 env = mix(base * 0.35, u_fogColor * 1.1, smoothstep(-0.15, 0.25, up));
      c = mix(c, env * (glass ? 0.6 : 1.0), fres * (glass ? 0.45 : 0.18)) + spec * (glass ? 0.9 : 0.55);
    }
  }
  if (!lamp) c = c * u_ambientTint + base * headLight(vWorld) * 0.8;
  c = applyFog(c, distance(vWorld, view_position));
  gl_FragColor = vec4(c, 0.0);
}
`;

export const skyVS = /* glsl */ `
attribute vec3 aPosition;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
varying vec3 vDir;
void main(void) {
  vDir = aPosition;
  vec4 wp = matrix_model * vec4(aPosition, 1.0);
  gl_Position = matrix_viewProjection * wp;
  gl_Position.z = gl_Position.w * 0.99999;
}
`;

export const skyFS = /* glsl */ `
uniform sampler2D u_cloudTex;
uniform vec3 u_sunDir;
uniform float u_rain;
uniform float u_time;
uniform vec3 u_fogColor;
uniform float u_sunAmount;
uniform vec3 u_zenith;
uniform vec3 u_horizon;
uniform vec3 u_sunColor;
uniform float u_clouds;
uniform float u_night;
uniform float u_snow;
varying vec3 vDir;
void main(void) {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.2, 1.0);
  vec3 c = mix(u_horizon, u_zenith, pow(max(h, 0.0), 0.55));
  float sd = max(dot(d, u_sunDir), 0.0);
  float day = 1.0 - u_night;
  // low sun: wide warm glow along the horizon on its side
  c += u_sunColor * pow(sd, 2.5) * 0.3 * (1.0 - smoothstep(0.0, 0.45, h)) * day;
  c += u_sunColor * pow(sd, 6.0) * 0.4 * day;
  // sun disc by day, a pale moon at night
  c += mix(vec3(1.0, 0.95, 0.8), vec3(0.85, 0.88, 0.95), u_night) * smoothstep(0.9975, 0.9985, sd) * mix(1.5, 0.9, u_night);
  vec2 cuv = d.xz / (max(d.y, 0.02) + 0.25) * 0.35 + vec2(u_time * 0.004, 0.0);
  float cl = texture2D(u_cloudTex, cuv).r;
  float cover = mix(u_clouds, 0.05, u_rain);
  float cloud = smoothstep(cover, cover + 0.3, cl) * smoothstep(-0.02, 0.15, d.y);
  // stars between the clouds
  vec3 sc = floor(d * 260.0);
  float star = step(0.9984, fract(sin(dot(sc, vec3(12.9898, 78.233, 37.719))) * 43758.5453));
  c += vec3(0.9) * star * u_night * smoothstep(0.08, 0.3, d.y) * (1.0 - cloud) * (1.0 - u_rain);
  vec3 cloudCol = mix(vec3(1.0, 0.98, 0.95), u_sunColor, 0.35) * day + u_horizon * 1.4 * u_night;
  cloudCol = mix(cloudCol, vec3(0.42, 0.44, 0.47) * day + u_horizon * 0.9 * u_night, u_rain);
  c = mix(c, cloudCol, cloud * 0.85);
  vec3 overcast = mix(vec3(0.5, 0.52, 0.55), vec3(0.32, 0.34, 0.37), cl);
  overcast = mix(overcast, vec3(0.76, 0.78, 0.82) + cl * 0.1, u_snow);
  overcast = mix(overcast, u_horizon * (0.7 + cl * 0.6), u_night);
  c = mix(c, overcast, u_rain * 0.9);
  c = mix(c, u_fogColor, smoothstep(0.12, -0.05, d.y));
  // sky mask in alpha, weighted toward the sun disc for god rays
  float mask = (1.0 - cloud * 0.8) * (1.0 - u_rain) * u_sunAmount;
  gl_FragColor = vec4(c, mask);
}
`;

/** Volumetric-looking light shafts: camera-facing ribbons stretched along the sun ray. */
export const shaftVS = /* glsl */ `
attribute vec3 aPosition;   // shaft top
attribute vec3 aNormal;     // x = length, y = width, z = phase
attribute vec2 aUv;         // x across (0..1), y along (0..1)
uniform mat4 matrix_viewProjection;
uniform vec3 view_position;
uniform vec3 u_sunDir;
varying vec2 vUv;
varying float vPhase;
varying float vFade;
void main(void) {
  vec3 axis = -u_sunDir;
  vec3 toCam = normalize(view_position - aPosition);
  vec3 side = normalize(cross(axis, toCam));
  vec3 p = aPosition + axis * (aUv.y * aNormal.x) + side * (aUv.x - 0.5) * aNormal.y;
  float d = distance(p, view_position);
  vFade = smoothstep(3.0, 14.0, d) * (1.0 - smoothstep(110.0, 190.0, d));
  vUv = aUv;
  vPhase = aNormal.z;
  gl_Position = matrix_viewProjection * vec4(p, 1.0);
}
`;

export const shaftFS = /* glsl */ `
uniform float u_sunAmount;
uniform vec3 u_sunColor;
uniform float u_time;
varying vec2 vUv;
varying float vPhase;
varying float vFade;
void main(void) {
  float across = sin(vUv.x * 3.14159);
  across *= across;
  float stripes = 0.55 + 0.45 * sin(vUv.x * 19.0 + vPhase * 7.0 + sin(u_time * 0.3 + vPhase) * 1.5);
  float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
  float i = across * stripes * along * vFade * u_sunAmount * 0.32;
  // quantize intensity a little: PS2-era banding
  i = floor(i * 24.0) / 24.0;
  gl_FragColor = vec4(normalize(u_sunColor + 0.001) * 1.4 * vec3(1.0, 0.92, 0.75) * i, 0.0);
}
`;

export const rainVS = /* glsl */ `
attribute vec3 aPosition;   // random seed in [0,1]^3
attribute vec2 aUv;         // x across, y along streak
uniform mat4 matrix_viewProjection;
uniform vec3 view_position;
uniform float u_time;
uniform float u_snow;
varying float vA;
void main(void) {
  vec3 box = vec3(36.0, 22.0, 36.0);
  // rain streaks fall fast; snowflakes drift down slowly and sway
  vec3 vel = mix(vec3(1.2, -16.0, 0.6), vec3(0.9, -2.2, 0.5), u_snow);
  vec3 local = mod(aPosition * box * 7.0 - view_position + vel * u_time * (0.8 + aPosition.x * 0.4), box) - box * 0.5;
  local.x += sin(u_time * 1.3 + aPosition.y * 40.0) * 0.7 * u_snow;
  local.z += cos(u_time * 1.1 + aPosition.z * 40.0) * 0.5 * u_snow;
  vec3 p = view_position + local;
  vec3 dir = normalize(vel);
  vec3 toCam = normalize(view_position - p);
  vec3 side = normalize(cross(dir, toCam));
  p += dir * aUv.y * mix(0.9, 0.05, u_snow) + side * (aUv.x - 0.5) * mix(0.035, 0.05, u_snow);
  float d = length(local);
  vA = smoothstep(1.0, 3.0, d) * (1.0 - smoothstep(12.0, 18.0, d)) * mix(aUv.y, 1.0, u_snow);
  gl_Position = matrix_viewProjection * vec4(p, 1.0);
}
`;

export const rainFS = /* glsl */ `
uniform float u_rain;
uniform float u_rainAmt;
uniform float u_snow;
uniform vec3 u_ambientTint;
varying float vA;
void main(void) {
  vec3 col = mix(vec3(0.62, 0.66, 0.72) * 0.55, vec3(0.95), u_snow) * min(vec3(1.2), u_ambientTint * 1.3 + 0.15);
  gl_FragColor = vec4(col * vA * u_rain * u_rainAmt, 0.0);
}
`;

export const blobVS = /* glsl */ `
attribute vec3 aPosition;
attribute vec2 aUv;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
varying vec2 vUv;
void main(void) {
  vUv = aUv;
  gl_Position = matrix_viewProjection * (matrix_model * vec4(aPosition, 1.0));
}
`;

export const blobFS = /* glsl */ `
varying vec2 vUv;
void main(void) {
  vec2 d = (vUv - 0.5) * 2.0;
  float a = 1.0 - smoothstep(0.55, 1.0, length(d * vec2(1.0, 0.85)));
  a = floor(a * 4.0) / 4.0;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * 0.55);
}
`;

/** Full-screen output pass: fake PS2 -> composite TV signal. */
export const postVS = /* glsl */ `
attribute vec3 aPosition;
varying vec2 vUv;
void main(void) {
  vUv = aPosition.xy * 0.5 + 0.5;
  gl_Position = vec4(aPosition.xy, 0.0, 1.0);
}
`;

export const postFS = /* glsl */ `
uniform sampler2D u_cur;
uniform sampler2D u_prev;
uniform vec2 u_res;         // internal resolution
uniform float u_field;      // 0 / 1 alternating each frame
uniform float u_interlace;  // 0..1
uniform float u_scanlines;  // 0..1
uniform vec3 u_sunScreen;   // xy = sun position in uv, z = strength
uniform float u_fade;       // 0 = black, 1 = full
uniform vec3 u_sunColor;
uniform float u_trip;
uniform float u_tripT;
varying vec2 vUv;

vec3 hueRot(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}

float bayer4(vec2 p) {
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  int i = x + y * 4;
  float m[16];
  m[0]=0.0; m[1]=8.0; m[2]=2.0; m[3]=10.0;
  m[4]=12.0; m[5]=4.0; m[6]=14.0; m[7]=6.0;
  m[8]=3.0; m[9]=11.0; m[10]=1.0; m[11]=9.0;
  m[12]=15.0; m[13]=7.0; m[14]=13.0; m[15]=5.0;
  for (int k = 0; k < 16; k++) { if (k == i) return m[k] / 16.0; }
  return 0.0;
}

void main(void) {
  vec2 pix = floor(vUv * u_res);
  vec2 suv = (pix + 0.5) / u_res;
  vec2 px = vec2(1.0 / u_res.x, 0.0);

  // trip: swirl and ripple the picture
  if (u_trip > 0.001) {
    vec2 q = suv - 0.5;
    float r = length(q);
    float a = atan(q.y, q.x) + u_trip * 0.07 * sin(r * 10.0 - u_tripT * 2.2);
    q = vec2(cos(a), sin(a)) * r * (1.0 + u_trip * 0.025 * sin(u_tripT * 1.7));
    suv = 0.5 + q + u_trip * 0.004 * vec2(sin(suv.y * 24.0 + u_tripT * 4.0), cos(suv.x * 19.0 + u_tripT * 3.3));
  }

  // composite-video horizontal smear
  vec4 cc = texture2D(u_cur, suv);
  vec3 c = cc.rgb * 0.8 + texture2D(u_cur, suv - px).rgb * 0.13 + texture2D(u_cur, suv + px).rgb * 0.07;
  if (u_trip > 0.001) {
    // colour channels drift apart, and the last frame lingers as a zooming ghost
    vec2 off = u_trip * 0.006 * vec2(cos(u_tripT * 2.1), sin(u_tripT * 1.6));
    c.r = mix(c.r, texture2D(u_cur, suv + off).r, u_trip);
    c.b = mix(c.b, texture2D(u_cur, suv - off).b, u_trip);
    vec3 ghost = texture2D(u_prev, (suv - 0.5) * 0.96 + 0.5).rgb;
    c = mix(c, max(c, hueRot(ghost, 1.5)), u_trip * 0.3);
  }

  // interlace: every other line still holds the previous field
  float odd = mod(pix.y + u_field, 2.0);
  if (odd > 0.5) {
    vec3 p = texture2D(u_prev, suv).rgb * 0.7 + texture2D(u_prev, suv - px).rgb * 0.3;
    c = mix(c, p, u_interlace * 0.7);
  }

  // screen-space god rays from the sky mask toward the sun
  if (u_sunScreen.z > 0.001) {
    vec2 delta = (u_sunScreen.xy - suv) / 28.0;
    vec2 s = suv;
    float acc = 0.0;
    float w = 1.0;
    for (int i = 0; i < 28; i++) {
      s += delta;
      acc += texture2D(u_cur, s).a * w;
      w *= 0.94;
    }
    float r = acc / 12.0;
    float fall = 1.0 - smoothstep(0.0, 0.9, distance(suv * vec2(u_res.x / u_res.y, 1.0), u_sunScreen.xy * vec2(u_res.x / u_res.y, 1.0)));
    c += normalize(u_sunColor + 0.001) * vec3(1.15, 0.95, 0.7) * r * fall * u_sunScreen.z * 0.3;
  }

  // GT-era look: a touch of contrast and warmth
  c = (c - 0.5) * 1.06 + 0.5;
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.1);
  if (u_trip > 0.001) {
    c = hueRot(c, u_trip * u_tripT * 1.8);
    c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.0 + u_trip * 0.5);
  }

  // 16-bit framebuffer with ordered dither
  float b = bayer4(pix) - 0.5;
  c = floor(clamp(c, 0.0, 1.0) * 63.0 + 0.5 + b) / 63.0;

  // scanline gaps between the internal lines when upscaled
  float fy = fract(vUv.y * u_res.y);
  c *= 1.0 - u_scanlines * 0.22 * smoothstep(0.55, 1.0, abs(fy - 0.5) * 2.0);

  // gentle vignette
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * 0.35;

  gl_FragColor = vec4(c * u_fade, 1.0);
}
`;

export const particleVS = /* glsl */ `
attribute vec3 aPosition;
attribute vec2 aUv;
attribute vec4 aColor;
uniform mat4 matrix_viewProjection;
uniform vec3 view_position;
varying vec2 vUv;
varying vec4 vColor;
varying float vDist;
void main(void) {
  vUv = aUv;
  vColor = aColor;
  vDist = distance(aPosition, view_position);
  gl_Position = matrix_viewProjection * vec4(aPosition, 1.0);
}
`;

export const particleFS = /* glsl */ `
uniform vec3 u_ambientTint;
varying vec2 vUv;
varying vec4 vColor;
varying float vDist;
${FOG}
void main(void) {
  vec2 d = vUv * 2.0 - 1.0;
  float a = 1.0 - smoothstep(0.4, 1.0, length(d));
  a = floor(a * 3.0 + 0.5) / 3.0; // hard-edged, banded sprite
  vec3 c = applyFog(vColor.rgb * u_ambientTint, vDist);
  gl_FragColor = vec4(c, a * vColor.a);
}
`;

/** Open water: sky reflection with fresnel, pixelated ripples and a sun glint. */
export const waterFS = /* glsl */ `
uniform sampler2D u_tex;
uniform vec3 u_ambientTint;
uniform vec3 u_zenith;
uniform vec3 u_horizon;
uniform vec3 u_sunDir;
uniform vec3 u_sunColor;
uniform float u_night;
uniform float u_time;
uniform vec3 view_position;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vWorld;
${FOG}
void main(void) {
  vec3 v = normalize(vWorld - view_position);
  vec2 w = texture2D(u_tex, vWorld.xz * 0.03 + vec2(u_time * 0.012, u_time * 0.007)).gb - 0.5;
  w += texture2D(u_tex, vWorld.xz * 0.011 - vec2(u_time * 0.006, 0.0)).gb - 0.5;
  vec3 n = normalize(vec3(w.x * 0.18, 1.0, w.y * 0.18));
  vec3 r = reflect(v, n);
  vec3 sky = mix(u_horizon, u_zenith, pow(clamp(r.y, 0.0, 1.0), 0.55));
  float fres = 0.15 + 0.85 * pow(1.0 - max(dot(-v, n), 0.0), 4.0);
  vec3 c = mix(vColor.rgb * u_ambientTint, sky, fres * 0.85);
  float sp = pow(max(dot(r, u_sunDir), 0.0), 90.0);
  c += u_sunColor * floor(sp * 6.0) / 6.0 * 1.6 * (1.0 - u_night * 0.6);
  c = applyFog(c, distance(vWorld, view_position));
  gl_FragColor = vec4(c, 0.0);
}
`;

/** Additive light halos (street lamps, lit windows' glow). Only at night. */
export const glowFS = /* glsl */ `
uniform sampler2D u_tex;
uniform float u_night;
uniform float u_fogDensity;
uniform vec3 view_position;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vWorld;
void main(void) {
  vec2 d = vUv * 2.0 - 1.0;
  float a = 1.0 - smoothstep(0.0, 1.0, length(d));
  a = floor(a * a * 5.0) / 5.0;
  float f = exp(-pow(distance(vWorld, view_position) * u_fogDensity, 1.6));
  gl_FragColor = vec4(vColor.rgb * a * u_night * f, 0.0);
}
`;
