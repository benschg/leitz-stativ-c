/**
 * Shaders of the light path. All work in the frame of the stand, in mm, on the table that
 * Beam.tsx makes from lib/lightpath.ts: radius, centre and brightness of the light by height.
 */
import { IGN, LINEAR_DEPTH } from "./glsl";

const PATH = /* glsl */ `
uniform sampler2D tBody;
uniform vec2 uRange;
uniform vec3 uMiddle, uIn, uOut, uFacing;
uniform float uWidth, uIris, uSpec, uTime, uFront;
uniform highp sampler3D tGrain;

vec4 body(float y) { return textureLod(tBody, vec2((y - uRange.x) / (uRange.y - uRange.x), 0.5), 0.0); }
float wayUp(float y) { return 300.0 + max(y - uMiddle.y, 0.0); }

/** Light sets out from the window and climbs. */
float arrived(float way) { return 1.0 - smoothstep(uFront - 12.0, uFront + 5.0, way); }

/** Uneven panes, curtain folds and the bars of the window leave shafts in the light, all the way through. */
float shafts(vec2 q) {
  float n = texture(tGrain, vec3(q * 0.017, 0.5)).r + 0.5 * texture(tGrain, vec3(q * 0.047, 0.2)).g;
  vec2 bar = (q - vec2(1.6, -3.4)) / vec2(0.9, 0.7);
  return (0.28 + 0.98 * n) * (1.0 - 0.34 * exp(-bar.x * bar.x)) * (1.0 - 0.26 * exp(-bar.y * bar.y));
}

/** Round in the middle, soft at the rim. */
float across(float d) { return (1.0 - smoothstep(0.80, 1.04, d)) * (1.0 - 0.45 * d * d); }

/** Daylight on its way to the mirror. */
float before(vec3 p) {
  vec3 q = p - uMiddle;
  float along = dot(q, uIn), way = 300.0 + along;
  if (along > 40.0 || way < 0.0) return 0.0;
  vec3 side = q - uIn * along;
  return across(length(side) / uWidth) * shafts(vec2(q.x, side.y / uIn.z)) * smoothstep(-0.15, 0.15, dot(q, uFacing)) * smoothstep(0.0, 190.0, way) * arrived(way);
}

/** Light from the mirror up to the eye. */
float after(vec3 p) {
  if (p.y < uRange.x || p.y > uRange.y) return 0.0;
  vec4 b = body(p.y);
  vec2 q = (p.xz - b.yz) / b.x;
  float f = across(length(q)) * shafts(q * uWidth);
  if (p.y < uIris) f *= smoothstep(-0.15, 0.15, dot(p - uMiddle, uFacing));
  return f * b.w * arrived(wayUp(p.y));
}`;

/** The haze that makes the beam visible (rgb), and how much light falls on surfaces near it (alpha). */
export const BEAM = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tDepth, tNormal;
uniform vec2 uTan, uClip, uWalls2;
uniform vec3 uEye, uGlowTint, uSpecimen;
uniform vec4 uWalls;
uniform mat3 uTurn;
uniform float uOpenCut, uBound, uImage;
${LINEAR_DEPTH}
${IGN}
${PATH}

float haze(vec3 p) {
  vec3 q = p * 0.0085 + vec3(uTime * 0.0021, -uTime * 0.0042, uTime * 0.0017);
  return 0.55 + 0.6 * texture(tGrain, q).r + 0.3 * texture(tGrain, q * 2.7 + 0.37).g;
}

/** Interval in which a ray runs inside a cylinder of radius r around the axis through c. */
vec2 cross_(vec3 ro, vec3 rd, vec3 c, vec3 axis, float r) {
  vec3 o = ro - c, d = rd - axis * dot(rd, axis);
  o -= axis * dot(o, axis);
  float a = dot(d, d), b = dot(o, d), k = b * b - a * (dot(o, o) - r * r);
  if (k < 0.0 || a < 1e-7) return vec2(1.0, -1.0);
  k = sqrt(k);
  return vec2(-b - k, -b + k) / a;
}

/** Most samples go where the ray passes closest to the axis: there the light is thinnest and brightest. */
struct Walk { float near, spread, from, to; };
Walk plan(vec3 ro, vec3 rd, vec3 c, vec3 axis, vec2 t, float r) {
  vec3 o = ro - c, d = rd - axis * dot(rd, axis);
  o -= axis * dot(o, axis);
  float near = -dot(o, d) / max(dot(d, d), 1e-6), gap = length(o + d * near);
  float s = max(gap, 0.6 * r);
  return Walk(near, s, atan((t.x - near) / s), atan((t.y - near) / s));
}
float place(Walk w, float u, out float dt) {
  float a = tan(mix(w.from, w.to, u));
  dt = (w.to - w.from) * w.spread * (1.0 + a * a) / float(STEPS);
  return w.near + w.spread * a;
}

/** Walls around the light at height y. They keep it off everything outside. */
float zone(float y) { return y < uWalls.x ? 0.0 : y < uWalls.y ? 1.0 : y < uWalls.z ? 2.0 : y < uWalls.w ? 3.0 : y < uWalls2.x ? 4.0 : y < uWalls2.y ? 5.0 : 6.0; }
float wall(float z) { return z == 1.0 ? 17.8 : z == 3.0 ? 9.7 : z == 4.0 ? 13.7 : z == 5.0 ? 11.2 : 95.0; }

float falling(vec3 P, vec3 N) {
  float z = zone(P.y), sum = 0.0;
  bool cut = uOpenCut > 0.5 && abs(P.x) < 0.5;
  if (cut || length(P.xz) < wall(z)) {
    for (int i = -3; i <= 3; i++) {
      float k = float(i), y = P.y + k * (3.0 + 2.6 * abs(k)), w = 3.0 + 5.2 * abs(k);
      if (y < uRange.x || y > uRange.y || (!cut && zone(y) != z)) continue;
      vec4 b = body(y);
      vec3 L = vec3(b.y, y, b.z) + N * b.x * 0.7 - P;
      float l = dot(L, L) + 3.0;
      sum += w * min(b.w * b.x * b.x, 260.0) * max(dot(N, L), 0.0) / (l * sqrt(l)) * arrived(wayUp(y));
    }
  }
  if (P.y < uWalls.x + 20.0) for (int i = 0; i < 6; i++) {
    float a = 10.0 + 7.0 * float(i * i) + 6.0 * float(i);
    vec3 L = uMiddle - uIn * a + N * uWidth * 0.7 - P;
    float l = dot(L, L) + 3.0;
    sum += (13.0 + 14.0 * float(i)) * uWidth * uWidth * max(dot(N, L), 0.0) / (l * sqrt(l)) * arrived(300.0 - a) * smoothstep(300.0, 110.0, a);
  }
  return sum * 0.0032;
}

void main() {
  vec3 ray = vec3((vUv * 2.0 - 1.0) * uTan, -1.0), rd = normalize(uTurn * ray), ro = uEye;
  float raw = textureLod(tDepth, vUv, 0.0).r, end = raw >= 1.0 ? 1e5 : distanceOf(raw) * length(ray), dt;
  float j = ign(gl_FragCoord.xy + 3.7 * floor(uTime * 60.0));
  vec3 c = vec3(0.0);

  vec2 t = cross_(ro, rd, uMiddle, uIn, uWidth * 1.06);
  t = vec2(max(t.x, 0.0), min(t.y, end));
  if (t.y > t.x) {
    Walk w = plan(ro, rd, uMiddle, uIn, t, uWidth);
    float sum = 0.0;
    for (int i = 0; i < STEPS; i++) { vec3 p = ro + rd * place(w, (float(i) + j) / float(STEPS), dt); sum += before(p) * haze(p) * dt; }
    c += uGlowTint * sum;
  }
  t = cross_(ro, rd, vec3(0.0), vec3(0.0, 1.0, 0.0), uBound);
  vec2 s = (uRange - ro.y) / (abs(rd.y) < 1e-5 ? 1e-5 : rd.y);
  t = vec2(max(max(t.x, min(s.x, s.y)), 0.0), min(min(t.y, max(s.x, s.y)), end));
  if (t.y > t.x) {
    Walk w = plan(ro, rd, vec3(0.0), vec3(0.0, 1.0, 0.0), t, body(ro.y + rd.y * 0.5 * (t.x + t.y)).x);
    vec3 dyed = uGlowTint * uSpecimen;
    for (int i = 0; i < STEPS; i++) {
      vec3 p = ro + rd * place(w, (float(i) + j) / float(STEPS), dt);
      c += (p.y > uSpec ? dyed : uGlowTint) * after(p) * haze(p) * dt;
    }
  }
  c *= 0.023;

  // The specimen lights up in its own colour, and its picture hangs in the eyepiece.
  for (int i = 0; i < 2; i++) {
    float y = i == 0 ? uSpec + 0.35 : uImage, at = (y - ro.y) / rd.y;
    if (at < 0.0 || at > end) continue;
    vec3 q = ro + rd * at;
    vec4 b = body(y);
    float r = i == 0 ? 2.6 : 5.9, d = length(q.xz) / r;
    float spots = smoothstep(0.35, 0.7, texture(tGrain, vec3(q.xz * (i == 0 ? 0.06 : -0.017), 0.4)).r);
    c += uSpecimen * uSpecimen * (1.0 - smoothstep(0.72, 1.0, d)) * mix(1.0, 0.45, spots) * (i == 0 ? 1.5 : 0.6) * min(b.w, 1.0) * arrived(wayUp(y));
  }

  float light = 0.0;
  if (raw < 1.0) {
    vec3 P = ro + rd * end, N = normalize(uTurn * textureLod(tNormal, vUv, 0.0).xyz);
    light = falling(P, N);
    // Things that stand in the light itself: the leaves of the iris, the mount, the mirror.
    vec3 q = P + N * 0.6;
    light += 1.5 * min(after(q), 2.0) * max(dot(N, -uOut), 0.0) + 1.5 * before(q) * max(dot(N, -uIn), 0.0);
    float glass = 1.0 - smoothstep(0.6, 1.2, abs(dot(P - uMiddle, uFacing)));
    c += uGlowTint * before(P + uFacing) * glass * 0.5;
  }
  gl_FragColor = vec4(c, light);
}`;

/** Lines of constant width on the screen. */
export const RAY_VERT = /* glsl */ `
attribute vec3 next;
attribute vec4 info;
attribute vec3 tint;
attribute vec2 corner;
varying vec4 vAt;
varying vec3 vRay, vTint;
varying vec2 vSpan;
uniform vec2 uPixel;
uniform float uHalfWidth;
void main() {
  vec4 A = modelViewMatrix * vec4(position, 1.0), B = modelViewMatrix * vec4(next, 1.0);
  vec4 a = projectionMatrix * A, b = projectionMatrix * B;
  vec2 d = (b.xy / b.w - a.xy / a.w) * 0.5 / uPixel;
  float len = max(length(d), 1e-3);
  d /= len;
  float wide = 6.0 * uHalfWidth * max(1.0, 0.00095 / uPixel.y);
  vec4 c = mix(a, b, corner.x);
  c.xy += (vec2(-d.y, d.x) * corner.y + d * (corner.x * 2.0 - 1.0) * 0.12) * wide * 2.0 * uPixel * c.w;
  vAt = vec4(c.xy, c.w, -mix(A.z, B.z, corner.x));
  vRay = vec3(corner.y * 6.0, mix(info.x, info.y, corner.x), mix(info.z, info.w, corner.x));
  vSpan = vec2(corner.x * len, len) / max(1.0, 0.00095 / uPixel.y);
  vTint = tint;
  gl_Position = c;
}`;

export const RAY_FRAG = /* glsl */ `
varying vec4 vAt;
varying vec3 vRay, vTint;
varying vec2 vSpan;
uniform sampler2D tDepth;
uniform vec2 uClip;
uniform vec3 uGlowTint;
${LINEAR_DEPTH}
${PATH}
void main() {
  float way = vRay.y, x = abs(vRay.x);
  float here = arrived(way) * vRay.z;
  #ifdef INK
    // Second colour of a print: fine red lines, arrowheads show the direction.
    if (vTint.y > 0.1 && vTint.y < 0.4) discard;
    float per = max(fwidth(way), 1e-4), head = (1.0 - fract(way / 74.0 - uTime * 0.16)) * 74.0 / per;
    float w = 0.62;
    if (vTint.y > 0.5) { w = 1.25; head = vSpan.y - vSpan.x; }
    if (head < 9.0) w = max(w, head * 0.42);
    float a = (1.0 - smoothstep(w - 0.45, w + 0.45, x)) * step(0.02, here) * min(1.0, 0.35 + here);
    gl_FragColor = vec4(0.66, 0.14, 0.06, a);
  #else
    float there = distanceOf(textureLod(tDepth, vAt.xy / vAt.z * 0.5 + 0.5, 0.0).r);
    if (vAt.w > there + 0.5) discard;
    float core = exp(-x * x * 1.5), halo = exp(-x * x * 0.16);
    vec3 own = vTint.x < -0.5 ? vec3(1.0, 0.42, 0.13) : vTint.x > 0.5 ? vec3(0.36, 0.70, 1.0) : vec3(1.0, 0.80, 0.50);
    vec3 c = mix(uGlowTint, own, smoothstep(uSpec - 26.0, uSpec, way - 300.0 + uMiddle.y));
    // Light runs along: soft pulses, each ray in its own time.
    float u = fract(way / 84.0 - uTime * 0.85 + vTint.z), run = pow(smoothstep(0.0, 0.8, u), 3.0) * (1.0 - smoothstep(0.8, 1.0, u));
    float bright = here * mix(0.30, 0.46, smoothstep(uSpec - 10.0, uSpec + 10.0, way - 300.0 + uMiddle.y)) * (1.0 + 1.5 * run);
    if (vTint.y > 0.5) {
      float left = vSpan.y - vSpan.x, w = left < 9.0 ? left * 0.42 : 0.9;
      core = 1.0 - smoothstep(w - 0.5, w + 0.5, x);
      halo *= 0.5;
      c = vec3(1.0, 0.95, 0.85);
      bright = here * 1.6;
    }
    gl_FragColor = vec4((c * (core + 0.16 * halo) + core * core * run * 0.35) * bright, 0.0);
  #endif
}`;

/** Dust, seen only where light falls on it. */
export const MOTES_VERT = /* glsl */ `
attribute vec4 seed;
varying vec4 vAt;
varying float vGlow;
uniform vec2 uPixel;
${PATH}
void main() {
  float a = seed.y * 6.2832 + uTime * 0.05 * (seed.z - 0.5), r = sqrt(seed.z);
  vec3 p;
  if (seed.w < 0.56) {
    float back = 290.0 * fract(seed.x + uTime * 0.0035 * (seed.y - 0.3));
    vec3 side = normalize(cross(uIn, vec3(1.0, 0.0, 0.0)));
    p = uMiddle - uIn * back + (vec3(1.0, 0.0, 0.0) * cos(a) + side * sin(a)) * r * uWidth;
  } else {
    float y = mix(uMiddle.y, uRange.y, fract(seed.x + uTime * 0.002 * (seed.y + 0.2)));
    vec4 b = body(y);
    p = vec3(b.y + cos(a) * r * b.x, y, b.z + sin(a) * r * b.x);
  }
  p += 2.2 * vec3(sin(uTime * 0.31 + seed.x * 40.0), sin(uTime * 0.23 + seed.y * 40.0), sin(uTime * 0.27 + seed.z * 40.0));
  vec4 v = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * v;
  vAt = vec4(gl_Position.xyw, -v.z);
  float twinkle = 0.55 + 0.45 * sin(uTime * (0.7 + seed.w) + seed.x * 60.0);
  vGlow = min(before(p) + after(p), 2.5) * twinkle;
  gl_PointSize = clamp((0.9 + 1.7 * seed.y * seed.y) * 760.0 / -v.z, 1.0, 7.0) * max(1.0, 0.00095 / uPixel.y);
}`;

export const MOTES_FRAG = /* glsl */ `
varying vec4 vAt;
varying float vGlow;
uniform sampler2D tDepth;
uniform vec2 uClip;
uniform vec3 uGlowTint;
${LINEAR_DEPTH}
void main() {
  if (vGlow < 0.01 || vAt.w > distanceOf(textureLod(tDepth, vAt.xy / vAt.z * 0.5 + 0.5, 0.0).r)) discard;
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(mix(uGlowTint, vec3(1.0), 0.35) * vGlow * 1.05 * exp(-3.5 * d * d), 0.0);
}`;

export const SOLID_CUT_VERT = /* glsl */ `
#include <clipping_planes_pars_vertex>
varying vec3 vN, vP;
varying vec4 vAt;
void main() {
  vN = normalMatrix * normal;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
  vP = mvPosition.xyz;
  vAt = vec4(gl_Position.xyw, -mvPosition.z);
}`;

/** Lenses and slide where light goes through: rims shine, cut faces glow from within. */
export const GLASS_LIT = /* glsl */ `
#include <clipping_planes_pars_fragment>
varying vec3 vN, vP;
varying vec4 vAt;
uniform sampler2D tDepth;
uniform mat4 uToLocal;
uniform float uOpenCut;
uniform vec2 uClip;
uniform vec3 uGlowTint;
${LINEAR_DEPTH}
${PATH}
void main() {
  #include <clipping_planes_fragment>
  if (vAt.w > distanceOf(textureLod(tDepth, vAt.xy / vAt.z * 0.5 + 0.5, 0.0).r) + 0.4) discard;
  vec3 p = (uToLocal * vec4(vP, 1.0)).xyz;
  vec4 b = body(p.y);
  float inside = p.y < uRange.x || p.y > uRange.y ? 0.0 : 1.0 - smoothstep(b.x * 0.85, b.x + 2.5, length(p.xz - b.yz));
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vP))), 2.2), cut = gl_FrontFacing ? 0.0 : uOpenCut;
  float glow = (inside * sqrt(min(b.w, 4.0)) * (0.03 + 0.42 * rim + 0.13 * cut) + 0.05 * rim) * arrived(wayUp(p.y));
  gl_FragColor = vec4(mix(uGlowTint, vec3(0.75, 0.92, 1.0), 0.45) * glow, 0.0);
}`;
