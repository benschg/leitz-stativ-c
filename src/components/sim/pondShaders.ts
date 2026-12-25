import type { SpeciesId } from "@/lib/pond";

/**
 * Living specimens. The water is drawn full frame; every creature is a quad with a program of its own,
 * multiplied into the specimen texture. Units are µm, x points ahead.
 * `S` is a small blur; a larger one, for being above or below the plane in focus, is applied afterwards.
 */
const LIB = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uvec2 pcg(uvec2 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v = v ^ (v >> 16u);
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  return v ^ (v >> 16u);
}
vec2 h2(vec2 c, uint s) { return vec2(pcg(uvec2(ivec2(c)) + uvec2(s * 7919u, s * 104729u))) / 4294967295.0; }
float h1(vec2 c, uint s) { return h2(c, s).x; }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i, 5u), h1(i + vec2(1, 0), 5u), f.x), mix(h1(i + vec2(0, 1), 5u), h1(i + vec2(1, 1), 5u), f.x), f.y);
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
uniform float uPx;
uniform float S;
/** Inside a distance, softened by the blur. */
float cov(float d, float soft) { float s = max(max(soft, S), uPx * 0.7); return 1.0 - smoothstep(-s, s, d); }
/** A line of half width r. Blurred or thinner than a pixel, it pales. */
float lin(float d, float r) { float w = max(r, max(S, uPx * 0.7)); return (1.0 - smoothstep(w * 0.55, w * 1.45, abs(d))) * (r / w); }
/** Fades detail of a size too fine for the blur or the screen. */
float keep(float size) { return smoothstep(1.3, 3.2, size / max(uPx, S * 0.8)); }
/** Noise with cells of a given size, which turns into an even tone when out of focus. */
float grain(vec2 p, float size) { return mix(0.5, noise(p), keep(size)); }
vec3 dye(vec3 t, vec3 c, float a) { return t * mix(vec3(1.0), c, clamp(a, 0.0, 1.0)); }
float cap(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0)); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
`;

// ---------------------------------------------------------------- the water
export const WATER = LIB + /* glsl */ `
in vec2 vUv;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
uniform vec2 uStage;
uniform float uAngle, uSpan, uTime, uDrop;

/** A green thread of Spirogyra: cells end to end, each with a coiled ribbon. */
void thread(inout vec3 T, vec2 p, float an, float off, float bow, float w) {
  vec2 t = vec2(cos(an), sin(an)), n = vec2(-t.y, t.x);
  float s = dot(p, t), d = dot(p, n) - off - bow * sin(s * 0.0013 + off);
  if (abs(d) > w + 30.0) return;
  float in_ = cov(abs(d) - w, 0.8);
  T = dye(T, vec3(0.90, 0.95, 0.84), in_);
  T = dye(T, vec3(0.42, 0.47, 0.36), lin(abs(d) - w, 0.9) * 0.8);
  float cell = s / 124.0, ci = floor(cell + 0.5);
  T = dye(T, vec3(0.42, 0.47, 0.36), lin((cell - ci) * 124.0, 1.0) * in_ * 0.75);
  float inner = smoothstep(0.5, 0.44, abs(fract(cell) - 0.5));
  float ph = s * 0.088 + off;
  for (int i = 0; i < 2; i++) {
    float y = (w - 4.0) * sin(ph + float(i) * 3.14159);
    float slope = (w - 4.0) * 0.088 * cos(ph + float(i) * 3.14159);
    float r = abs(d - y) / sqrt(1.0 + slope * slope);
    T = dye(T, vec3(0.34, 0.62, 0.22), cov(r - 2.9, 0.6) * inner * in_ * (0.55 + 0.3 * step(0.0, slope)));
  }
}

void main() {
  vec2 o = (vUv - 0.5) * uSpan;
  vec2 p = rot(-uAngle) * vec2(-o.x, o.y) - uStage;
  vec3 T = vec3(0.978, 0.986, 0.955);
  float murk = noise(p * 0.0042 + 3.0) * 0.6 + noise(p * 0.011) * 0.4;
  T = dye(T, vec3(0.95, 0.955, 0.87), murk);

  thread(T, p, 0.42, 520.0, 70.0, 19.0);
  thread(T, p, 0.61, -760.0, 110.0, 24.0);
  thread(T, p, 2.15, 1240.0, 90.0, 17.0);

  // flakes of rotting leaf
  float f = noise(p * 0.0065 + 11.0) * 0.55 + noise(p * 0.021 + 5.0) * 0.3 + noise(p * 0.07) * 0.15;
  float flake = smoothstep(0.685, 0.735, f);
  T = dye(T, vec3(0.70, 0.58, 0.38), flake * (0.55 + 0.45 * noise(p * 0.16)));

  // small boat-shaped diatoms
  vec2 g = floor(p / 170.0), r = h2(g, 3u), q2 = h2(g, 4u);
  if (q2.x < 0.62) {
    vec2 d = rot(q2.y * 6.283) * (p - (g + 0.2 + 0.6 * r) * 170.0);
    float u = d.x / 24.0, w = 5.2 * pow(max(1.0 - u * u, 0.0), 0.7);
    float s = abs(u) >= 1.0 ? length(vec2(abs(d.x) - 24.0, d.y)) : abs(d.y) - w;
    T = dye(T, vec3(0.86, 0.74, 0.42), cov(s, 0.4) * 0.8);
    T = dye(T, vec3(0.62, 0.42, 0.14), cov(abs(abs(d.y) - w * 0.55) - 1.2, 0.4) * step(abs(u), 0.72) * 0.7);
    T = dye(T, vec3(0.42, 0.38, 0.28), lin(s, 0.55) * 0.8);
  }
  // bacteria, trembling
  vec2 bg = floor(p / 27.0), br = h2(bg, 7u);
  if (br.y < 0.34) {
    vec2 c = (bg + 0.25 + 0.5 * h2(bg, 8u)) * 27.0 + 2.6 * vec2(sin(uTime * (3.0 + 5.0 * br.x) + br.y * 40.0), cos(uTime * (4.0 + 3.0 * br.y) + br.x * 30.0));
    T = dye(T, vec3(0.42, 0.44, 0.38), cov(length(p - c) - 0.8, 0.3) * 0.6);
  }
  // where the water ends
  float e = length(p) + 26.0 * (noise(p * 0.004) - 0.5) - uDrop;
  T = dye(T, vec3(0.16, 0.17, 0.15), smoothstep(-46.0, -6.0, e) * smoothstep(16.0, 2.0, e) * 0.92);
  T = mix(T, vec3(0.965) * (0.95 + 0.05 * noise(p * 0.03)), smoothstep(4.0, 18.0, e));
  oA = vec4(1.0, 1.0, 1.0, 0.0);
  oB = vec4(T, 0.0);
}`;

/** Places a creature's quad in the specimen texture; or, flat, fills a small picture with it, to be blurred afterwards. */
export const QUAD_VERT = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uAt;    // x, y, heading, scale
uniform vec4 uBox;   // half size, centre
uniform vec2 uStage;
uniform float uAngle, uSpan, S, uFlat;
out vec2 q;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  q = uBox.zw + c * (uBox.xy + 1.5 * S);   // blur reaches further out
  vec2 r = rot(uAngle) * (uAt.xy + rot(uAt.z) * q + uStage);
  gl_Position = vec4(mix(vec2(-r.x, r.y) / uSpan * 2.0, c, uFlat), 0.0, 1.0);
}`;

/** Out of focus, every point of the creature spreads into a disc of radius S. */
export const DEFOCUS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uT;
uniform vec4 uBox;
uniform vec2 uUsed;   // the part of the picture that is in use
uniform float S;
in vec2 q;
out vec4 o;
void main() {
  vec4 sum = vec4(0.0);
  vec2 half_ = 0.5 / vec2(textureSize(uT, 0));   // stay clear of the unused part
  for (int i = 0; i < 30; i++) {
    float a = float(i) * 2.39996;
    vec2 uv = (q + S * sqrt((float(i) + 0.5) / 30.0) * vec2(cos(a), sin(a)) - uBox.zw) / uBox.xy * 0.5 + 0.5;
    sum += texture(uT, clamp(uv * uUsed, half_, uUsed - half_));
  }
  o = sum / 30.0;
}`;

const HEAD = LIB + /* glsl */ `
in vec2 q;
out vec4 o;
/** Beat, contraction, seed, time. */
uniform float ph, k, sd, uTime;
`;

const creature = (body: string) => `${HEAD}
void main() {
  vec3 T = vec3(1.0);
  float h = 0.0;
  ${body}
  o = vec4(T, clamp(h, 0.0, 1.0));
}`;

export interface Drawing {
  /** Half size and centre of the quad, µm. */
  box: [number, number, number, number];
  frag: string;
}

export const DRAWINGS: Record<SpeciesId, Drawing> = {
  // ------------------------------------------------------------ slipper animal
  paramecium: {
    box: [132, 52, 0, 0],
    frag: creature(/* glsl */ `
  vec2 p = q;
  p.y += 4.5 * sin(p.x * 0.016 - ph * 0.9);
  float u = p.x / 110.0, L = 110.0;
  float w = 31.0 * pow(max(1.0 - u * u, 0.0), 0.54) * (1.0 - 0.19 * u);
  float d = abs(u) >= 1.0 ? length(vec2(abs(p.x) - L, p.y)) : (abs(p.y) - w) * 0.9;
  float side = p.y < 0.0 ? -1.0 : 1.0;
  // the coat of hairs, beating in waves
  float beat = 0.5 + 0.5 * sin(p.x * 0.75 + side * 0.8 - uTime * 26.0);
  float comb = mix(0.55, 0.5 + 0.5 * sin(p.x * 2.1 + d * 0.35 * sin(p.x * 0.09 - uTime * 11.0)), keep(3.0));
  float fringe = step(0.0, d) * (1.0 - smoothstep(4.0 + 5.0 * beat, 8.0 + 5.0 * beat, d));
  T = dye(T, vec3(0.50, 0.52, 0.47), fringe * comb * 0.55 * cov(d - 13.0, 1.0));
  float body = cov(d, 0.7);
  T = dye(T, vec3(0.855, 0.87, 0.80), body);
  T = dye(T, vec3(0.80, 0.81, 0.73), cov(d + 9.0, 6.0) * (0.35 + 0.65 * grain(p * 0.16 + vec2(uTime * 0.25, 0.0), 6.0)));
  T = dye(T, vec3(0.40, 0.43, 0.38), lin(d + 0.9, 1.0) * 0.85);
  T = dye(T, vec3(0.62, 0.64, 0.58), lin(d + 5.0, 0.8) * 0.5);
  // it turns about its long axis, so the mouth groove comes and goes
  float roll = ph * 1.1, gy = 15.0 * sin(roll), face = 0.5 + 0.5 * cos(roll);
  float gt = clamp((p.x + 4.0) / 92.0, 0.0, 1.0);
  float gd = p.y - mix(gy, gy * 0.1 - 13.0, gt) - 6.0 * sin(gt * 3.14);
  float gr = step(-4.0, p.x) * step(p.x, 92.0);
  T = dye(T, vec3(0.62, 0.64, 0.56), lin(gd, 3.4) * gr * face * 0.8);
  T = dye(T, vec3(0.45, 0.46, 0.40), cov(length((p - vec2(-7.0, gy)) * vec2(0.55, 1.0)) - 4.4, 1.0) * (0.3 + 0.5 * face));
  // large nucleus
  T = dye(T, vec3(0.76, 0.77, 0.72), cov(length((p - vec2(12.0, -gy * 0.7)) / vec2(23.0, 11.5)) * 12.0 - 12.0, 1.6) * 0.75);
  // food on its way round
  for (int i = 0; i < 8; i++) {
    float a = uTime * 0.16 + float(i) * 0.785 + sd;
    vec2 c = vec2(-14.0 + 62.0 * cos(a), 12.5 * sin(a));
    float r = 4.4 + 2.4 * fract(sd * 3.1 + float(i) * 0.37), e = length(p - c);
    vec3 col = i % 3 == 0 ? vec3(0.46, 0.60, 0.26) : i % 3 == 1 ? vec3(0.62, 0.50, 0.28) : vec3(0.56, 0.56, 0.42);
    T = dye(T, col, cov(e - r, 0.8) * 0.62);
    T = dye(T, vec3(0.45), lin(e - r, 0.5) * 0.35);
  }
  // two pumps, filling and emptying in turn
  for (int i = 0; i < 2; i++) {
    float t = fract(uTime * 0.17 + float(i) * 0.5 + sd);
    float r = t < 0.88 ? 2.0 + 7.5 * t : 8.6 * (1.0 - (t - 0.88) / 0.12);
    vec2 c = p - vec2(i == 0 ? 63.0 : -66.0, 3.0);
    float e = length(c), star = abs(sin(atan(c.y, c.x) * 3.0)) * e;
    T = mix(T, vec3(0.985, 0.99, 0.965), cov(e - r, 0.7) * 0.92 * body);
    T = dye(T, vec3(0.36, 0.38, 0.34), lin(e - r, 0.8) * 0.75);
    T = mix(T, vec3(0.97), lin(star, 1.1) * step(r, e) * (1.0 - smoothstep(14.0, 19.0, e)) * (1.0 - t) * 0.6 * body);
  }
  h = body * 0.55 + fringe * 0.1;
`),
  },

  // ------------------------------------------------------------ euglena
  euglena: {
    box: [56, 20, 16, 0],
    frag: creature(/* glsl */ `
  float L = mix(27.0, 17.0, k), W = mix(5.6, 9.6, k);
  vec2 p = q;
  p.y += 1.9 * sin(p.x * 0.11 - uTime * 7.0) * (1.0 - k);
  float u = p.x / L;
  float w = W * pow(max(1.0 - u * u, 0.0), 0.62) * (1.0 + 0.2 * u);
  float d = abs(u) >= 1.0 ? length(vec2(abs(p.x) - L, p.y)) : (abs(p.y) - w) * 0.92;
  float body = cov(d, 0.35);
  T = dye(T, vec3(0.82, 0.90, 0.70), body);
  vec2 g = floor(p / 3.7);
  float disc = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = g + vec2(i, j), r = h2(c + 40.0, 21u);
    disc = max(disc, cov(length((p - (c + 0.25 + 0.5 * r) * 3.7) * vec2(0.8, 1.0)) - 1.55, 0.25));
  }
  float green = mix(0.72, disc, keep(2.6)) * smoothstep(0.74, 0.56, u) * smoothstep(-0.97, -0.8, u) * cov(d + 0.8, 0.4);
  T = dye(T, vec3(0.30, 0.60, 0.19), green * 0.92);
  T = dye(T, vec3(0.30, 0.38, 0.22), lin(d + 0.25, 0.45) * 0.9);
  T = mix(T, vec3(0.94, 0.97, 0.88), cov(length((p - vec2(-L * 0.12, 0.4)) / vec2(4.2, 2.2)) * 2.2 - 2.2, 0.3) * 0.6 * body);
  T = dye(T, vec3(0.80, 0.10, 0.04), cov(length(p - vec2(L * 0.70, W * 0.2)) - 1.65, 0.25) * 0.95);
  // the whip that pulls it along
  float fx = p.x - L * 0.97, fy = 4.4 * sin(fx * 0.30 - uTime * 24.0) * smoothstep(0.0, 14.0, fx);
  T = dye(T, vec3(0.35), lin(p.y - fy, 0.30) * step(0.0, fx) * step(fx, 37.0) * (1.0 - 0.7 * k));
  h = body * 0.6;
`),
  },

  // ------------------------------------------------------------ volvox
  volvox: {
    box: [214, 214, 0, 0],
    frag: creature(/* glsl */ `
  const float R = 200.0;
  float r = length(q) / R, d = (r - 1.0) * R;
  float body = cov(d, 1.4);
  T = dye(T, vec3(0.93, 0.955, 0.865), body);
  T = dye(T, vec3(0.66, 0.74, 0.55), lin(d + 1.0, 1.2) * 0.7);
  if (r < 1.0) {
    // daughters, deep inside
    for (int i = 0; i < 7; i++) {
      float fi = float(i) + floor(sd);
      vec3 c = normalize(vec3(sin(fi * 12.9), sin(fi * 4.7 + 1.0), cos(fi * 7.3))) * (0.36 + 0.2 * fract(fi * 0.618)) * R;
      c.xz = rot(ph) * c.xz;
      float rj = 31.0 + 15.0 * fract(fi * 0.73), e = length(q - c.xy) - rj;
      float a = cov(e, 1.6);
      vec2 g = q - c.xy;
      float dots = mix(0.6, smoothstep(0.35, 0.75, noise(g * 0.33 + fi * 9.0 + vec2(ph * 4.0, 0.0))), keep(3.0));
      T = dye(T, vec3(0.55, 0.74, 0.36), a * (0.45 + 0.4 * dots));
      T = dye(T, vec3(0.30, 0.48, 0.16), lin(e + 1.5, 1.6) * 0.6);
    }
    // the shell of cells, near and far side
    for (int s = 0; s < 2; s++) {
      vec3 n = vec3(q / R, (s == 0 ? 1.0 : -1.0) * sqrt(1.0 - r * r));
      n.xz = rot(-ph) * n.xz;
      const float D = 0.118;
      float row = floor(asin(clamp(n.y, -1.0, 1.0)) / D + 0.5), la = row * D;
      float cnt = max(1.0, floor(6.28318 * cos(la) / D)), lo = atan(n.z, n.x);
      float col = floor(lo / 6.28318 * cnt + 0.5 + 0.5 * mod(row, 2.0)) - 0.5 * mod(row, 2.0), lc = col / cnt * 6.28318;
      vec2 j = (h2(vec2(row, mod(col, cnt)), 31u) - 0.5) * D * 0.4;
      vec3 c = vec3(cos(la + j.x) * cos(lc + j.y), sin(la + j.x), cos(la + j.x) * sin(lc + j.y));
      float e = length(n - c) * R;
      float dot_ = cov(e - 4.1, 0.9);
      T = dye(T, vec3(0.28, 0.54, 0.16), mix(0.16, dot_, keep(9.0)) * (s == 0 ? 0.92 : 0.42) * body);
    }
  }
  h = body * 0.35 + 0.35 * body * smoothstep(0.85, 1.0, r);
`),
  },

  // ------------------------------------------------------------ amoeba
  amoeba: {
    box: [205, 185, 10, 0],
    frag: creature(/* glsl */ `
  float t = uTime + sd * 7.0;
  vec2 p = q + 3.0 * vec2(noise(q * 0.035 + t * 0.12), noise(q * 0.035 + 9.0 - t * 0.1));
  float d = length(p - vec2(-16.0, 4.0 * sin(t * 0.21))) - 54.0;
  for (int i = 0; i < 7; i++) {
    float fi = float(i), an = (fi - 3.0) * 0.80 + 0.32 * sin(t * 0.17 + fi * 2.1);
    float out_ = pow(0.5 + 0.5 * sin(t * (0.19 + 0.021 * fi) + fi * 1.9), 1.6);
    float L = 50.0 + 98.0 * out_ * (0.62 + 0.38 * cos(an));
    vec2 e = L * vec2(cos(an), sin(an)), m = e * 0.55 + 16.0 * out_ * vec2(-sin(an), cos(an)) * sin(fi * 3.0 + t * 0.2);
    d = smin(d, cap(p, vec2(0.0), m) - 21.0, 26.0);
    d = smin(d, cap(p, m, e) - 12.5, 20.0);
  }
  float body = cov(d, 0.9), core = cov(d + 9.0, 4.5);
  T = dye(T, vec3(0.925, 0.94, 0.90), body);
  T = dye(T, vec3(0.47, 0.49, 0.43), lin(d + 0.6, 0.95) * 0.85);
  // the grainy inside streams towards the tips
  vec2 f = p - vec2(t * 11.0, 0.0);
  float gr = grain(f * 0.22, 4.5) * 0.5 + grain(f * 0.55 + 3.0, 1.8) * 0.5;
  T = dye(T, vec3(0.70, 0.71, 0.60), core * (0.35 + 0.75 * gr));
  vec2 g = floor(f / 8.5), r = h2(g, 13u);
  T = dye(T, vec3(0.38, 0.37, 0.28), cov(length(f - (g + 0.2 + 0.6 * r) * 8.5) - 0.8 - 0.9 * r.x, 0.3) * core * 0.7 * keep(2.5));
  // nucleus
  vec2 nc = p - vec2(-34.0 + 5.0 * sin(t * 0.13), 13.0);
  float e = length(nc) - 17.0;
  T = dye(T, vec3(0.74, 0.75, 0.70), cov(e, 1.2) * (0.6 + 0.3 * grain(nc * 0.4, 2.5)));
  T = dye(T, vec3(0.42, 0.43, 0.38), lin(e, 0.9) * 0.75);
  // meals
  for (int i = 0; i < 5; i++) {
    float fi = float(i), a = t * 0.05 + fi * 1.27;
    vec2 c = p - vec2(4.0 + 44.0 * cos(a), 30.0 * sin(a + 0.4));
    float rr = 7.0 + 5.0 * fract(fi * 0.62 + sd), l = length(c);
    T = mix(T, vec3(0.955, 0.965, 0.93), cov(l - rr - 3.0, 1.0) * 0.6 * body);
    T = dye(T, i % 2 == 0 ? vec3(0.40, 0.62, 0.22) : vec3(0.64, 0.48, 0.24), cov(l - rr, 1.4) * 0.8);
  }
  // pump
  float pt = fract(t * 0.07), pr = pt < 0.93 ? 4.0 + 13.0 * pt : 16.0 * (1.0 - (pt - 0.93) / 0.07);
  float pe = length(p - vec2(-58.0, -14.0)) - pr;
  T = mix(T, vec3(0.985, 0.99, 0.97), cov(pe, 0.9) * body);
  T = dye(T, vec3(0.42, 0.44, 0.40), lin(pe, 0.8) * 0.8 * body);
  h = body * 0.5 + core * 0.3;
`),
  },

  // ------------------------------------------------------------ bell animal
  vorticella: {
    box: [168, 46, -80, 0],
    frag: creature(/* glsl */ `
  float L = mix(235.0, 40.0, k);
  // stalk, a coil when it has snapped back
  float s = clamp(-q.x / L, 0.0, 1.0);
  float env = smoothstep(0.0, 0.10, s) * smoothstep(1.0, 0.92, s), amp = mix(2.2, 9.5, k) * env;
  float w0 = mix(2.0, 6.5, k) * 6.28318;
  float y = amp * sin(s * w0), sl = amp * w0 / L * cos(s * w0);
  float ds = (q.y - y) / sqrt(1.0 + sl * sl), on = step(q.x, 0.0) * step(-L, q.x);
  T = dye(T, vec3(0.80, 0.82, 0.76), cov(abs(ds) - 2.7, 0.4) * on * 0.7);
  T = dye(T, vec3(0.46, 0.48, 0.42), (lin(abs(ds) - 2.6, 0.5) * 0.6 + lin(ds - 0.7 * sin(q.x * 0.09), 0.75) * 0.8) * on);
  T = dye(T, vec3(0.55, 0.48, 0.34), cov(length(q - vec2(-L - 4.0, 0.0)) - 7.0 - 4.0 * noise(q * 0.2), 1.5) * 0.7);
  // bell
  vec2 b = q;
  float u = clamp(b.x / 64.0, 0.0, 1.0);
  float w = 6.0 + 20.0 * pow(u, 0.5) + 6.0 * smoothstep(0.80, 0.97, u);
  float open_ = max((abs(b.y) - w) * 0.86, max(-b.x, b.x - 64.0));
  float ball = length((b - vec2(25.0, 0.0)) * vec2(0.94, 1.0)) - 24.0;
  float d = mix(open_, ball, smoothstep(0.1, 0.7, k));
  float lid = length((b - vec2(64.0, 0.0)) / vec2(7.5, 27.0)) * 9.0 - 9.0;
  d = min(d, mix(lid, 40.0, smoothstep(0.05, 0.3, k)));
  float body = cov(d, 0.6);
  T = dye(T, vec3(0.86, 0.88, 0.80), body);
  T = dye(T, vec3(0.80, 0.81, 0.72), cov(d + 5.0, 3.0) * (0.3 + 0.7 * grain(b * 0.3, 3.3)));
  T = dye(T, vec3(0.38, 0.41, 0.35), lin(d + 0.5, 0.9) * 0.9);
  T = dye(T, vec3(0.45, 0.47, 0.41), lin(b.x - 60.0, 1.0) * step(abs(b.y), 31.0) * (1.0 - smoothstep(0.05, 0.3, k)) * 0.7);
  // crown of hairs, running round
  float cx = b.x - 66.0, ring = step(0.0, cx) * smoothstep(34.0, 29.0, abs(b.y) - cx * 0.25);
  float hair = 0.5 + 0.5 * sin(b.y * 0.62 + cx * 0.14 - ph * 30.0), hair2 = 0.5 + 0.5 * sin(b.y * 0.62 - cx * 0.14 + ph * 30.0);
  float fan = ring * (1.0 - smoothstep(9.0, 15.0, cx)) * (1.0 - smoothstep(0.0, 0.25, k));
  T = dye(T, vec3(0.44, 0.46, 0.40), fan * mix(0.4, max(hair, hair2), keep(5.0)) * 0.62);
  // horseshoe nucleus, pump, food
  vec2 n = b - vec2(33.0, 1.0);
  T = dye(T, vec3(0.70, 0.71, 0.63), cov(abs(length(n) - 12.5) - 3.3, 0.8) * smoothstep(-0.55, -0.35, n.x / 12.5 + 0.2) * 0.8 * body);
  float pt = fract(uTime * 0.2 + sd), pe = length(b - vec2(50.0, 10.0)) - (1.5 + 5.0 * pt);
  T = mix(T, vec3(0.98), cov(pe, 0.5) * body);
  T = dye(T, vec3(0.42), lin(pe, 0.55) * 0.7 * body);
  for (int i = 0; i < 4; i++) {
    float a = uTime * 0.3 + float(i) * 1.6;
    float e = length(b - vec2(27.0 + 11.0 * cos(a), 11.0 * sin(a))) - 3.3;
    T = dye(T, i % 2 == 0 ? vec3(0.46, 0.60, 0.26) : vec3(0.66, 0.52, 0.30), cov(e, 0.6) * 0.75 * body);
  }
  h = body * 0.6 + 0.15 * cov(abs(ds) - 2.7, 0.4) * on;
`),
  },

  // ------------------------------------------------------------ wheel animal
  rotifer: {
    box: [205, 78, 0, 0],
    frag: creature(/* glsl */ `
  float st = mix(1.0, 0.56, k);
  vec2 p = q;
  p.x = (p.x + 165.0 * (1.0 - st)) / st - 165.0 * (1.0 - st) * 0.0;
  p.y /= mix(1.0, 1.25, k);
  p.y += 6.5 * sin(p.x * 0.011 + uTime * 0.9 + sd);
  float x = p.x;
  float w = 6.0 + 7.0 * smoothstep(-150.0, -112.0, x) + 29.0 * smoothstep(-108.0, -34.0, x) - 17.0 * smoothstep(28.0, 96.0, x) + 6.0 * smoothstep(98.0, 122.0, x);
  float d = max((abs(p.y) - w) * 0.92, max(-158.0 - x, x - 130.0));
  d = min(d, length((p - vec2(126.0, 0.0)) / vec2(17.0, 24.0)) * 18.0 - 18.0);
  float body = cov(d, 0.7);
  // two crowns whose beating hairs look like turning wheels
  float up = 1.0 - smoothstep(0.12, 0.45, k), sy = p.y < 0.0 ? -1.0 : 1.0;
  vec2 c = vec2(x - 143.0, abs(p.y) - 27.0);
  float r = length(c * vec2(1.15, 1.0)), an = atan(c.y, c.x) * sy;
  float wheel = cov(r - 21.0, 0.8) * up;
  T = dye(T, vec3(0.90, 0.91, 0.84), wheel);
  float spoke = smoothstep(0.35, 0.95, cos(an * 9.0 - uTime * 17.0));
  T = dye(T, vec3(0.34, 0.36, 0.30), lin(r - 20.0, 2.6) * (0.35 + 0.65 * spoke) * up);
  T = dye(T, vec3(0.42, 0.44, 0.38), step(20.0, r) * (1.0 - smoothstep(24.0, 33.0, r)) * mix(0.4, spoke, keep(5.0)) * up * 0.6);
  T = dye(T, vec3(0.88, 0.89, 0.82), body);
  T = dye(T, vec3(0.42, 0.44, 0.38), lin(d + 0.6, 0.95) * 0.9);
  // rings of the telescope
  for (int i = 0; i < 7; i++) {
    float xi = i < 4 ? -146.0 + 17.0 * float(i) : 74.0 + 17.0 * float(i - 4);
    T = dye(T, vec3(0.55, 0.57, 0.50), lin(x - xi - 1.5 * cos(p.y * 0.12), 0.7) * body * 0.7);
  }
  // jaws at work
  float chew = 2.0 + 1.8 * sin(uTime * 11.0);
  vec2 j = vec2(x - 58.0, abs(p.y) - chew);
  float jaw = max(length(j) - 10.5, -j.y);
  T = dye(T, vec3(0.52, 0.52, 0.42), cov(jaw, 0.7) * 0.8 * body);
  T = dye(T, vec3(0.32, 0.32, 0.26), lin(j.y, 0.7) * step(abs(j.x), 9.5) * body * 0.9);
  // stomach
  float gut = length((p - vec2(-6.0, 0.0)) / vec2(48.0, 20.0)) * 24.0 - 24.0 + 6.0 * (noise(p * 0.09 + vec2(uTime * 0.3, 0.0)) - 0.5);
  T = dye(T, vec3(0.64, 0.56, 0.26), cov(gut, 2.0) * (0.5 + 0.4 * grain(p * 0.22, 4.5)) * body);
  T = dye(T, vec3(0.44, 0.58, 0.24), cov(length(p - vec2(-22.0, 3.0)) - 11.0, 3.0) * 0.55 * body);
  // two red eyes, two toes
  T = dye(T, vec3(0.78, 0.10, 0.05), cov(length(vec2(x - 112.0, abs(p.y) - 6.5)) - 2.7, 0.4) * 0.95);
  T = dye(T, vec3(0.45, 0.47, 0.41), lin(cap(vec2(x, abs(p.y)), vec2(-157.0, 3.0), vec2(-171.0, 9.0)), 1.6) * 0.85);
  h = body * 0.55 + wheel * 0.2;
`),
  },

  // ------------------------------------------------------------ water bear
  tardigrade: {
    box: [212, 122, 0, 0],
    frag: creature(/* glsl */ `
  vec2 p = q;
  p.y += 5.0 * sin(p.x * 0.014 + ph * 0.5);
  float u = p.x / 160.0, sy = p.y < 0.0 ? -1.0 : 1.0;
  float w = 53.0 * pow(max(1.0 - pow(abs(u), 3.0), 0.0), 0.6) * (1.0 - 0.18 * smoothstep(0.2, 1.0, u)) * (1.0 + 0.05 * cos(p.x * 0.10 + 0.4));
  float d = abs(u) >= 1.0 ? length(vec2(abs(p.x) - 160.0, p.y)) : (abs(p.y) - w) * 0.9;
  d = smin(d, cap(p, vec2(140.0, 0.0), vec2(162.0, 0.0)) - 13.0, 14.0);
  float claws = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i), gait = ph + fi * 1.9 + (sy > 0.0 ? 0.0 : 3.14159);
    vec2 root = i < 3 ? vec2(92.0 - 64.0 * fi, 33.0) : vec2(-140.0, 14.0);
    float base = i < 3 ? 1.5 - 0.16 * fi : 2.72;
    float an = base - 0.40 * sin(gait), len = (i < 3 ? 46.0 : 36.0) + 5.0 * cos(gait);
    vec2 a = vec2(p.x, abs(p.y)), tip = root + len * vec2(cos(an), sin(an));
    d = smin(d, cap(a, root, tip) - 11.5, 13.0);
    for (int j = 0; j < 3; j++) {
      float ca = an + (float(j) - 1.0) * 0.42;
      vec2 e = tip + 9.0 * vec2(cos(an), sin(an)), f = e + 13.0 * vec2(cos(ca), sin(ca));
      claws = max(claws, lin(cap(a, e, f), 1.0));
    }
  }
  float body = cov(d, 0.8);
  T = dye(T, vec3(0.33, 0.31, 0.26), claws * (1.0 - body) * 0.9);
  T = dye(T, vec3(0.875, 0.875, 0.80), body);
  T = dye(T, vec3(0.83, 0.82, 0.72), cov(d + 11.0, 8.0) * 0.7);
  T = dye(T, vec3(0.38, 0.38, 0.32), lin(d + 0.7, 1.15) * 0.9);
  // folds between the segments
  for (int i = 0; i < 4; i++) T = dye(T, vec3(0.62, 0.62, 0.54), lin(p.x - (112.0 - 63.0 * float(i)) - 5.0 * cos(p.y * 0.05), 1.0) * cov(d + 3.0, 2.0) * 0.75);
  // gut full of green
  float gut = length((p - vec2(-22.0, 0.0)) / vec2(92.0, 25.0)) * 30.0 - 30.0 + 11.0 * (noise(p * 0.055 + sd) - 0.5) + 3.0 * cos(p.x * 0.10);
  T = dye(T, vec3(0.54, 0.58, 0.24), cov(gut, 2.5) * (0.55 + 0.45 * grain(p * 0.13, 7.7)));
  // floating store cells
  vec2 g = floor(p / 13.0), r = h2(g + 50.0, 17u);
  float cell = cov(length(p - (g + 0.25 + 0.5 * r) * 13.0) - 2.6 - 1.4 * r.x, 0.6);
  T = dye(T, vec3(0.68, 0.66, 0.52), cell * step(r.y, 0.62) * cov(d + 9.0, 2.0) * 0.6 * keep(6.0));
  // throat with its sucking bulb
  float bulb = length(p - vec2(96.0, 0.0)) - 14.0;
  T = dye(T, vec3(0.76, 0.75, 0.66), cov(bulb, 0.9) * 0.7);
  T = dye(T, vec3(0.42, 0.42, 0.36), max(lin(bulb, 0.9), lin(abs(p.y) - 2.6, 0.7) * step(108.0, p.x) * step(p.x, 168.0)) * 0.8);
  T = dye(T, vec3(0.10, 0.09, 0.08), cov(length(vec2(p.x - 120.0, abs(p.y) - 19.0)) - 3.7, 0.5) * 0.92);
  h = body * 0.62;
`),
  },

  // ------------------------------------------------------------ copepod larva
  nauplius: {
    box: [150, 128, 0, 0],
    frag: creature(/* glsl */ `
  vec2 p = q, a = vec2(q.x, abs(q.y));
  float u = p.x / 82.0;
  float w = 50.0 * pow(max(1.0 - u * u, 0.0), 0.5) * (1.0 + 0.24 * u);
  float d = abs(u) >= 1.0 ? length(vec2(abs(p.x) - 82.0, p.y)) : (abs(p.y) - w) * 0.88;
  // three pairs of legs: forward at rest, swept back in the stroke
  float legs = 0.0, hairs = 0.0;
  float idle = 0.07 * sin(ph * 5.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 root = vec2(52.0 - 27.0 * fi, 36.0 + 5.0 * fi);
    float an = 0.62 + 0.52 * fi + k * (1.75 - 0.2 * fi) + idle * (1.0 + fi);
    vec2 knee = root + 27.0 * vec2(cos(an), sin(an));
    float lean = an - 0.30 + 0.5 * k;
    vec2 tip = knee + (30.0 - 4.0 * fi) * vec2(cos(lean), sin(lean));
    legs = max(legs, max(cov(cap(a, root, knee) - 5.6 + 0.5 * fi, 0.7), cov(cap(a, knee, tip) - 3.7, 0.6)));
    if (i > 0) { vec2 t2 = knee + 24.0 * vec2(cos(lean + 0.75), sin(lean + 0.75)); legs = max(legs, cov(cap(a, knee, t2) - 2.9, 0.6)); }
    for (int j = 0; j < 4; j++) {
      float fa = lean + (float(j) - 1.5) * 0.24 * (1.0 - 0.5 * k);
      hairs = max(hairs, lin(cap(a, tip, tip + 36.0 * vec2(cos(fa), sin(fa))), 0.6));
    }
  }
  float body = cov(d, 0.7);
  T = dye(T, vec3(0.42, 0.40, 0.32), hairs * (1.0 - body) * 0.8);
  T = dye(T, vec3(0.80, 0.78, 0.66), legs * (1.0 - body));
  T = dye(T, vec3(0.38, 0.36, 0.28), lin(cap(a, vec2(-80.0, 6.0), vec2(-112.0, 14.0)), 0.9) * 0.85);
  T = dye(T, vec3(0.87, 0.855, 0.74), body);
  T = dye(T, vec3(0.36, 0.34, 0.27), lin(d + 0.9, 1.4) * 0.9);
  T = dye(T, vec3(0.60, 0.57, 0.45), lin(d + 6.0, 0.8) * 0.5);
  float gut = length((p - vec2(-14.0, 0.0)) / vec2(42.0, 19.0)) * 22.0 - 22.0 + 7.0 * (noise(p * 0.10 + vec2(uTime * 0.4, sd)) - 0.5);
  T = dye(T, vec3(0.80, 0.50, 0.20), cov(gut, 2.0) * (0.55 + 0.4 * grain(p * 0.2, 5.0)));
  for (int i = 0; i < 3; i++) T = dye(T, vec3(0.70, 0.68, 0.56), lin(cap(a, vec2(30.0 - 24.0 * float(i), 6.0), vec2(48.0 - 25.0 * float(i), 34.0)), 1.6) * body * 0.6);
  float lip = length((p - vec2(24.0, 0.0)) / vec2(17.0, 12.0)) * 14.0 - 14.0;
  T = dye(T, vec3(0.55, 0.52, 0.42), lin(lip, 0.8) * 0.6);
  // the single eye
  T = dye(T, vec3(0.72, 0.06, 0.04), cov(length(vec2(p.x - 64.0, abs(p.y) - 2.6)) - 4.8, 0.5) * 0.95);
  h = body * 0.65 + legs * 0.3;
`),
  },
};
