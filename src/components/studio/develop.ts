/**
 * The last steps from the exposed picture to the page. Four looks:
 *
 * colour      natural colour, for "Today"
 * autochrome  a colour plate as made from 1907 on: grains of dyed potato starch, warm and soft
 * photograph  an orthochromatic plate: blind to red, so brass turns darker than nickel
 * engraving   Fig. 1 in Leitz's manual: tone becomes the thickness of fine lines, which are
 *             slices through the object and so bend around tubes and knobs
 */
import * as THREE from "three";
import { BACKDROP_GLSL, FULLSCREEN, IGN, LINEAR_DEPTH, PACKING } from "./glsl";

export type Look = "colour" | "autochrome" | "photograph" | "engraving";

const EXPOSURE = 0.72;
const BLEED = 0.16;

const TONE = /* glsl */ `
/** Bright colours run towards white, as on film. Middle tones keep theirs. */
vec3 tone(vec3 x) {
  x = mix(x, vec3(luma(x)), ${BLEED.toFixed(3)}) * ${EXPOSURE.toFixed(3)};
  x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  return clamp(mix(vec3(luma(x)), x, ${(1 / (1 - BLEED)).toFixed(4)}), 0.0, 1.0);
}
vec3 display(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }`;

/** The scene brightness that comes out as the given page colour. */
export function inverseTone(css: string): THREE.Color {
  const c = new THREE.Color(css);
  const back = (y: number) => {
    const a = 2.51 - 2.43 * y, b = 0.03 - 0.59 * y, e = -0.14 * y;
    return (-b + Math.sqrt(b * b - 4 * a * e)) / (2 * a) / EXPOSURE;
  };
  const luma = (v: number[]) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  const y = [c.r, c.g, c.b], ly = luma(y);
  const x = y.map((v) => back(Math.min(0.97, ly + (v - ly) * (1 - BLEED)))), lx = luma(x);
  const [r, g, b] = x.map((v) => Math.max(0, lx + (v - lx) / (1 - BLEED)));
  return c.setRGB(r, g, b);
}

/** Desk and wall behind the model. In print it is the paper of the page. */
export const BACKDROP: Record<Look, THREE.Color> = {
  colour: inverseTone("#c6cabd"),
  autochrome: inverseTone("#d9cfb3"),
  photograph: inverseTone("#f3efd0"),
  engraving: inverseTone("#f3efd0"),
};

const COLLECT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tShot, tPrev;
uniform float uMix;
${PACKING}
${BACKDROP_GLSL}
void main() {
  vec4 s = texture2D(tShot, vUv);
  vec3 c = pack(min(max(s.rgb, 0.0) + backdrop(vUv) * (1.0 - s.a), vec3(40.0)));
  gl_FragColor = vec4(mix(texture2D(tPrev, vUv).rgb, c, uMix), 1.0);
}`;

/** Red line around the chosen part, thin where it is hidden behind others, and a hint of colour inside. */
const OUTLINE = /* glsl */ `
uniform sampler2D tMask;
uniform vec2 uPixel;
uniform float uScale;
vec4 outline(vec2 uv, vec3 ink) {
  vec2 m = texture2D(tMask, uv).rg, far = vec2(0.0);
  for (int i = 0; i < 12; i++) {
    float a = 0.523599 * float(i);
    far = max(far, textureLod(tMask, uv + vec2(cos(a), sin(a)) * uPixel * 1.7 * uScale, 0.0).rg);
  }
  float whole = max(far.y - m.y, 0.0), open = max(far.x - m.x, 0.0);
  float line = max(whole * mix(0.45, 1.0, smoothstep(0.0, 0.5, far.x)), open * 0.3 * step(0.5, m.y));
  return vec4(ink, clamp(line + m.x * 0.13, 0.0, 1.0));
}`;

/** For the light path the curtains are drawn: a faint blue evening stays, and what the beam itself lights up. */
const EVENING = /* glsl */ `
uniform sampler2D tLight;
uniform float uBeam, uNight;
vec3 evening(vec3 c, vec2 uv) {
  vec4 l = texture2D(tLight, uv);
  return c * mix(vec3(1.0), vec3(0.106, 0.122, 0.156), uNight) + (c * min(l.a, 3.0) * vec3(1.0, 0.80, 0.52) + l.rgb) * uBeam;
}`;

const COLOUR = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSum, tGlow, tDepth;
uniform vec3 uRed;
${PACKING}
${EVENING}
${TONE}
${IGN}
${OUTLINE}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 c = evening(unpack(texture2D(tSum, vUv).rgb), vUv);
  c = mix(c, texture2D(tGlow, vUv).rgb, 0.035 + 0.09 * uNight);
  vec3 v = display(tone(c));
  #ifdef AUTOCHROME
    float l = luma(v), dark = 1.0 - smoothstep(0.62, 0.95, l);
    v = mix(vec3(l), v, 0.88) * vec3(1.015, 1.0, 0.94);
    vec2 g = floor(gl_FragCoord.xy / (1.15 * uScale));
    v += (vec3(hash(g), hash(g + 17.3), hash(g + 43.7)) - 0.5) * vec3(0.085, 0.07, 0.10) * dark * (0.35 + l);
    v = mix(v, v * v * (3.0 - 2.0 * v), 0.12);
  #endif
  vec4 o = outline(vUv, uRed);
  v = mix(v, o.rgb, o.a);
  v += (ign(gl_FragCoord.xy) + ign(gl_FragCoord.yx + 47.0) - 1.0) / 255.0;
  gl_FragColor = vec4(v, 1.0);
  gl_FragDepth = texture2D(tDepth, vUv).r;
}`;

const PLATE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSum, tGlow, tDepth;
uniform vec3 uRed, uInk, uPaper, uBack;
${PACKING}
${OUTLINE}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** Brightness on a plate that sees blue and green but hardly any red. */
float expose(vec3 c) { return dot(c, vec3(0.12, 0.54, 0.34)); }
void main() {
  vec3 c = mix(unpack(texture2D(tSum, vUv).rgb), texture2D(tGlow, vUv).rgb, 0.08);
  float l = expose(c) / expose(uBack);
  float v = l * 1.9 / (l * 1.9 + 0.62) * 1.32;
  v = smoothstep(0.02, 1.0, clamp(v, 0.0, 1.0));
  v += (hash(floor(gl_FragCoord.xy / uScale)) - 0.5) * 0.06 * (1.0 - smoothstep(0.7, 1.0, v));
  vec3 p = mix(uInk, uPaper, clamp(v, 0.0, 1.0));
  vec4 o = outline(vUv, uRed);
  gl_FragColor = vec4(mix(p, o.rgb, o.a), 1.0);
  gl_FragDepth = texture2D(tDepth, vUv).r;
}`;

const ENGRAVE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tShot, tPrev, tDepth, tNormal;
uniform mat4 uInverse;
uniform vec2 uPixel, uClip;
uniform float uMix, uScale;
uniform vec3 uInk;
${BACKDROP_GLSL}
${LINEAR_DEPTH}
vec3 world(vec2 uv) {
  vec4 p = uInverse * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).r * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float dist(vec2 uv) { return distanceOf(texture2D(tDepth, uv).r); }
float expose(vec3 l) { return dot(max(l, 0.0), vec3(0.12, 0.54, 0.34)); }
float slice(vec3 w) { return dot(w, vec3(0.20, 0.93, 0.31)); }
float hatch(float c, float spacing, float dark, float perPx) {
  float t = abs(fract(c / spacing) - 0.5) * 2.0;
  float aa = clamp(perPx / spacing * 1.5, 0.02, 0.5);
  return 1.0 - smoothstep(dark - aa, dark + aa, t);
}
/** 1 where the instrument is, 0 on table and background. */
float solid(vec2 uv) { return step(0.5, texture2D(tNormal, uv).w); }
void main() {
  vec4 c = texture2D(tShot, vUv);
  float here = solid(vUv), dark;
  if (here > 0.5) {
    float l = expose(c.rgb / max(c.a, 1e-3));
    // An engraver gives black enamel some form, too.
    l += 0.11 * pow(max(dot(normalize(texture2D(tNormal, vUv).xyz), vec3(-0.45, 0.62, 0.64)), 0.0), 3.0);
    float v = l * 1.55 / (l * 1.55 + 0.40);
    dark = clamp(1.0 - smoothstep(0.03, 0.90, v), 0.0, 1.0);
  } else {
    // shadow on the table
    float shade = expose(c.rgb + backdrop(vUv) * (1.0 - c.a)) / expose(backdrop(vUv));
    dark = smoothstep(0.95, 0.35, shade) * 0.8;
  }
  vec3 w = world(vUv);
  float s0 = slice(w);
  vec2 dx = vec2(uPixel.x, 0.0), dy = vec2(0.0, uPixel.y);
  float gx = min(abs(slice(world(vUv + dx)) - s0), abs(slice(world(vUv - dx)) - s0));
  float gy = min(abs(slice(world(vUv + dy)) - s0), abs(slice(world(vUv - dy)) - s0));
  float perPx = max(length(vec2(gx, gy)), 1e-4);
  // Keep the lines about as fine everywhere: pick the nearest power of two and blend.
  float lod = log2(perPx * 3.1 * uScale);
  float base = floor(lod), f = smoothstep(0.35, 0.65, lod - base);
  float ink = mix(hatch(s0, exp2(base), dark, perPx), hatch(s0, exp2(base + 1.0), dark, perPx), f);
  ink = mix(ink, 1.0, smoothstep(0.86, 0.95, dark) * here);
  ink *= smoothstep(0.05, 0.12, dark);

  // outlines
  float r = 0.8 * uScale, d0 = dist(vUv);
  float dl = dist(vUv - dx * r), dr = dist(vUv + dx * r), du = dist(vUv + dy * r), dd = dist(vUv - dy * r);
  float bend = max(abs(dl + dr - 2.0 * d0), abs(du + dd - 2.0 * d0)) / d0;
  float al = solid(vUv - dx * r), ar = solid(vUv + dx * r), au = solid(vUv + dy * r), ad = solid(vUv - dy * r);
  float some = max(here, max(max(al, ar), max(au, ad)));
  float rim = some - min(min(al, ar), min(au, ad));
  ink = max(ink, max(smoothstep(0.0022, 0.0052, bend) * some, rim) * 0.92);
  gl_FragColor = mix(texture2D(tPrev, vUv), vec4(uInk * ink, ink), uMix);
}`;

const INK = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSum, tDepth;
uniform vec3 uRed;
${OUTLINE}
void main() {
  vec4 c = texture2D(tSum, vUv), o = outline(vUv, uRed);
  // The chosen part is printed in the second colour.
  c.rgb = mix(c.rgb, uRed * c.a, smoothstep(0.2, 0.5, texture2D(tMask, vUv).r));
  float line = max(o.a - texture2D(tMask, vUv).r * 0.13, 0.0);
  gl_FragColor = vec4(uRed * line, line) + c * (1.0 - line);
  gl_FragDepth = texture2D(tDepth, vUv).r;
}`;

/** Halves the picture. The first step also mixes in the light path. */
export const GLOW_DOWN = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tFrom;
uniform vec2 uPixel;
uniform float uFirst;
${PACKING}
${EVENING}
vec3 tap(vec2 o) {
  vec2 uv = vUv + o * uPixel;
  vec3 c = texture2D(tFrom, uv).rgb;
  if (uFirst > 0.5) c = evening(min(unpack(c), vec3(14.0)), uv);
  return c;
}
void main() {
  vec3 c = tap(vec2(0.0)) * 0.25;
  c += (tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0))) * 0.125;
  c += (tap(vec2(-2.0, 0.0)) + tap(vec2(2.0, 0.0)) + tap(vec2(0.0, -2.0)) + tap(vec2(0.0, 2.0))) * 0.0625;
  gl_FragColor = vec4(c, 1.0);
}`;

export const GLOW_UP = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tFrom;
uniform vec2 uPixel;
void main() {
  vec3 c = texture2D(tFrom, vUv).rgb * 4.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    if (x == 0 && y == 0) continue;
    c += textureLod(tFrom, vUv + vec2(x, y) * uPixel, 0.0).rgb * (x * y == 0 ? 2.0 : 1.0);
  }
  gl_FragColor = vec4(c / 16.0 * 0.82, 1.0);
}`;

export function developers() {
  const make = (fragmentShader: string, own: Record<string, unknown> = {}, defines: Record<string, string> = {}, depth = true) =>
    new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN, fragmentShader, defines,
      depthTest: depth, depthFunc: THREE.AlwaysDepth, depthWrite: depth, blending: THREE.NoBlending, transparent: true, toneMapped: false,
      uniforms: Object.fromEntries(Object.entries(own).map(([k, value]) => [k, { value }])),
    });
  const red = new THREE.Vector3(0.70, 0.19, 0.11), press = new THREE.Vector3(0.66, 0.14, 0.06);
  const ink = new THREE.Vector3(0.082, 0.071, 0.039), paper = new THREE.Vector3(0.953, 0.937, 0.816);
  const shared = () => ({ tSum: null, tMask: null, tDepth: null, uPixel: new THREE.Vector2(), uScale: 1 });
  const glowing = () => ({ ...shared(), tGlow: null, tLight: null, uBeam: 0, uNight: 0, uAspect: 1 });
  const gather = () => ({ tShot: null, tPrev: null, uMix: 1, uBack: new THREE.Color(), uAspect: 1 });
  return {
    collect: make(COLLECT, gather(), {}, false),
    engrave: make(ENGRAVE, { ...gather(), tDepth: null, tNormal: null, uInverse: new THREE.Matrix4(), uPixel: new THREE.Vector2(), uClip: new THREE.Vector2(), uScale: 1, uInk: ink }, {}, false),
    colour: make(COLOUR, { ...glowing(), uRed: red }),
    autochrome: make(COLOUR, { ...glowing(), uRed: press }, { AUTOCHROME: "" }),
    plate: make(PLATE, { ...glowing(), uRed: press, uInk: ink, uPaper: paper, uBack: BACKDROP.photograph }),
    ink: make(INK, { ...shared(), uRed: press }),
  };
}
