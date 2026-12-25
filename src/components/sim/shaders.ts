/**
 * The view down the tube, in two passes.
 *
 * 1. SPECIMEN draws the preparation itself, in micrometres, as two thin layers:
 *    rgb = transmitted light, a = optical thickness (what clear objects show up by).
 * 2. IMAGE forms the picture the eye sees: blur from focus error and aperture, contrast,
 *    diffraction fringes, slanting light, the lit patch from the mirror and the field stop.
 */
export const VERT = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const SPECIMEN = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
uniform int uKind;
uniform vec2 uStage;
uniform float uAngle;
uniform float uSpan;
uniform float uPx;
uniform float uStriae;
uniform float uCrack;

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
float fbm(vec2 p) { return 0.5 * noise(p) + 0.26 * noise(p * 2.03 + 7.1) + 0.14 * noise(p * 4.1 + 3.7) + 0.1 * noise(p * 8.3 + 1.9); }

/** Filled shape from a distance, at least one texel soft. */
float disc(float d, float r, float soft) { float s = max(soft, uPx * 0.7); return 1.0 - smoothstep(r - s, r + s, d); }
/** Line of half width r. Thinner than a texel it fades instead of flickering. */
float line(float d, float r) { float w = max(r, uPx * 0.7); return (1.0 - smoothstep(w * 0.55, w * 1.45, abs(d))) * (r / w); }
/** Fades detail of a given size before it can alias. */
float keep(float size) { return smoothstep(1.6, 3.4, size / uPx); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec3 dye(vec3 t, vec3 c, float a) { return t * mix(vec3(1.0), c, a); }

// ---------------------------------------------------------------- onion skin
float jit(float c, float row) { return (h1(vec2(c, row), 3u) - 0.5) * 0.46; }
void onion(vec2 p, out vec4 A, out vec4 B) {
  const float H = 72.0, L = 300.0;
  float wob = 10.0 * sin(p.x * 0.0058 + 1.7) + 13.0 * (noise(p * vec2(0.007, 0.004)) - 0.5);
  float v = (p.y + wob) / H, row = floor(v), fy = v - row;
  float slant = (h1(vec2(row, 9.0), 2u) - 0.5) * 80.0;
  float u = (p.x + h1(vec2(row, 3.0), 1u) * L * 5.0 + (fy - 0.5) * slant) / L;
  float c = floor(u);
  if (u < c + jit(c, row)) c -= 1.0; else if (u > c + 1.0 + jit(c + 1.0, row)) c += 1.0;
  float a0 = c + jit(c, row), a1 = c + 1.0 + jit(c + 1.0, row);
  float dx = min(u - a0, a1 - u) * L, dy = min(fy, 1.0 - fy) * H;
  float k = 9.0, h = max(k - abs(dx - dy), 0.0) / k;
  float d = min(dx, dy) - h * h * k * 0.25;
  vec2 id = vec2(c, row);
  float tone = 0.94 + 0.06 * h1(id, 11u);
  vec3 T = vec3(0.985, 0.965, 0.895) * tone;
  T = dye(T, vec3(0.90, 0.80, 0.52), 0.35 * exp(-max(d - 2.0, 0.0) / 3.2));
  float wall = line(d - 1.7, 0.6);
  T = dye(T, vec3(0.50, 0.36, 0.16), wall * 0.85);
  // nucleus, usually pushed against a wall
  vec2 r = h2(id, 21u);
  vec2 nd = vec2((u - mix(a0, a1, 0.2 + 0.6 * r.x)) * L, (fy - (r.y < 0.5 ? 0.21 : 0.79) - (r.y - 0.5) * 0.2) * H);
  nd = rot(r.x * 6.0) * nd;
  float ne = length(nd / vec2(1.18, 0.9));
  float nuc = disc(ne, 9.0, 0.7);
  float grain = noise(p * 0.9) * keep(1.4);
  T = dye(T, vec3(0.80, 0.55, 0.20) * (0.92 + 0.16 * grain), nuc * 0.82);
  T = dye(T, vec3(0.62, 0.40, 0.14), line(ne - 8.7, 0.45) * 0.55);
  float nl = min(length(nd - vec2(2.6, 1.2)), r.x > 0.45 ? length(nd + vec2(3.0, 1.6)) : 99.0);
  T = dye(T, vec3(0.60, 0.33, 0.10), disc(nl, 1.55, 0.35) * nuc * 0.75);
  // grains drifting along the strands of cytoplasm
  float strand = clamp(smoothstep(0.52, 0.74, noise(p * vec2(0.022, 0.085) + id * 3.1)) + 0.9 * smoothstep(9.0, 2.0, d) + smoothstep(22.0, 11.0, ne), 0.06, 1.0);
  float grainDot = 0.0;
  vec2 g = floor(p / 4.6);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 gc = g + vec2(i, j), gr = h2(gc, 31u), gs = h2(gc, 32u);
    if (gs.x > 0.62 * strand) continue;
    grainDot = max(grainDot, disc(length(p - (gc + gr) * 4.6), 0.24 + 0.52 * gs.y * gs.y, 0.2) * (0.45 + 0.55 * gs.y));
  }
  T = dye(T, vec3(0.62, 0.46, 0.22), grainDot * 0.7);
  A = vec4(T, 0.55 * smoothstep(0.0, 5.0, d) + 0.5 * nuc + 0.25 * grainDot);
  // far wall of the same cells, 16 um deeper
  vec2 g2 = floor((p + 40.0) / 9.0), q = h2(g2, 33u);
  float deep = disc(length(p + 40.0 - (g2 + 0.2 + 0.6 * q) * 9.0), 0.8, 0.3) * step(q.y, 0.3);
  B = vec4(dye(vec3(1.0), vec3(0.62, 0.48, 0.26), line(d - 3.4, 1.0) * 0.4 + deep * 0.5), 0.2 * smoothstep(0.0, 6.0, d));
}

// ---------------------------------------------------------------- blood
/** Nearest white cell: xy offset, z kind (0 none, 1 neutrophil, 2 lymphocyte, 3 eosinophil), w seed. */
vec4 whiteCell(vec2 p) {
  const float G = 118.0;
  vec2 g = floor(p / G);
  vec4 best = vec4(999.0, 999.0, 0.0, 0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = g + vec2(i, j), r = h2(c, 41u), s = h2(c, 42u);
    if (s.x > 0.62 && c != vec2(0.0)) continue;
    vec2 d = p - (c + 0.15 + 0.7 * r) * G;
    if (dot(d, d) < dot(best.xy, best.xy)) best = vec4(d, s.y < 0.66 || c == vec2(0.0) ? 1.0 : s.y < 0.92 ? 2.0 : 3.0, s.x + r.x * 9.0);
  }
  return best;
}
void blood(vec2 p, out vec4 A, out vec4 B) {
  vec3 T = vec3(0.992, 0.978, 0.972);
  float h = 0.0;
  float crowd = smoothstep(0.30, 0.62, fbm(p / 520.0 + 3.0));
  const float G = 8.0;
  vec2 g = floor(p / G);
  for (int j = -1; j <= 1; j++) for (int i = -2; i <= 2; i++) {
    vec2 c = g + vec2(i, j), r = h2(c, 1u), s = h2(c, 2u);
    if (s.x > mix(0.40, 0.92, crowd)) continue;
    // Every other row starts half a place later, and each cell strays from its place.
    vec2 ctr = (c + 0.5 + vec2(mod(c.y, 2.0) * 0.5 - 0.25, 0.0) + (r - 0.5) * vec2(0.96, 0.98)) * G;
    vec2 off = p - ctr;
    if (dot(off, off) > 20.0 + 30.0 * uPx * uPx) continue;
    vec4 w = whiteCell(ctr);
    if (w.z > 0.0 && length(w.xy) < (w.z == 2.0 ? 8.0 : 10.0)) continue;
    vec2 d = rot(s.y * 6.28) * off;
    float R = 3.62 * (0.95 + 0.1 * s.y);
    float q = length(d * vec2(1.0, 1.0 + 0.09 * (r.x - 0.3)));
    float a = disc(q, R, 0.28);
    float pale = smoothstep(0.72, 0.05, q / R);
    float rim = smoothstep(0.55, 0.82, q / R) * smoothstep(1.02, 0.86, q / R);
    float dens = 0.74 - 0.52 * pale + 0.14 * rim;
    T *= mix(vec3(1.0), vec3(0.90, 0.56, 0.55), a * dens);
    h += a * (0.55 + 0.25 * rim - 0.35 * pale);
  }
  vec4 w = whiteCell(p);
  if (w.z > 0.5) {
    float q = length(w.xy);
    vec2 d = rot(w.w * 6.28) * w.xy;
    float gr = noise(p * 1.9) * keep(0.8);
    if (w.z == 2.0) {
      float cell = disc(q, 5.0, 0.4), nuc = disc(length(d - vec2(0.5, 0.2)), 4.15, 0.35);
      T = dye(T, vec3(0.72, 0.80, 0.94), cell * 0.75);
      T = dye(T, vec3(0.42, 0.27, 0.56) * (0.86 + 0.28 * gr), nuc * 0.94);
      h += cell * 0.6 + nuc * 0.4;
    } else {
      float edge = 6.4 + 0.5 * sin(atan(d.y, d.x) * 3.0 + w.w);
      float cell = disc(q, edge, 0.45);
      bool eos = w.z == 3.0;
      T = dye(T, eos ? vec3(0.98, 0.78, 0.66) : vec3(0.95, 0.86, 0.92), cell * 0.85);
      vec2 cg = floor(p / 0.95), cr = h2(cg, 51u);
      float dots = disc(length(p - (cg + 0.25 + 0.5 * cr) * 0.95), eos ? 0.36 : 0.17, 0.1) * keep(0.7);
      T = dye(T, eos ? vec3(0.92, 0.42, 0.25) : vec3(0.72, 0.52, 0.76), dots * cell * (eos ? 0.8 : 0.55));
      int lobes = eos ? 2 : 3 + int(fract(w.w * 7.3) * 2.0);
      float nuc = 9.0; vec2 prev = vec2(0.0);
      for (int i = 0; i < lobes; i++) {
        float t = float(i) / float(lobes - 1);
        vec2 ctr = 2.9 * vec2(cos(2.6 * t + 0.4), sin(3.4 * t + 0.2) * 1.05) - vec2(0.2, 0.6);
        float e = length((d - ctr) * vec2(1.0, 0.86 + 0.3 * fract(w.w * float(i + 3)))) - (eos ? 2.35 : 1.85);
        if (i > 0) { vec2 ab = ctr - prev; float m = clamp(dot(d - prev, ab) / dot(ab, ab), 0.0, 1.0); nuc = min(nuc, length(d - prev - ab * m) - 0.42); }
        nuc = min(nuc, e); prev = ctr;
      }
      float na = disc(nuc, 0.0, 0.22);
      T = dye(T, vec3(0.44, 0.25, 0.56) * (0.84 + 0.32 * gr), na * 0.93);
      h += cell * 0.45 + na * 0.45;
    }
  }
  A = vec4(T, h);
  // platelets, in little groups
  vec2 pg = floor(p / 15.0), r = h2(pg, 61u);
  float group = smoothstep(0.52, 0.66, noise(p / 46.0 + 9.0));
  float pd = length(p - (pg + 0.2 + 0.6 * r) * 15.0) + 0.35 * (noise(p * 1.7) - 0.5);
  float pl = disc(pd, 1.05 + 0.5 * r.x, 0.3) * step(h1(pg, 62u), group);
  B = vec4(dye(vec3(1.0), vec3(0.62, 0.45, 0.72), pl * (0.6 + 0.3 * disc(pd, 0.55, 0.3))), pl * 0.4);
}

// ---------------------------------------------------------------- tubercle bacilli
float rods(vec2 p, float G, uint s, float amount) {
  vec2 g = floor(p / G);
  float a = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = g + vec2(i, j), r = h2(c, s), q = h2(c, s + 1u);
    float here = smoothstep(0.50, 0.68, noise(c * G / 38.0 + 4.0));
    if (q.x > amount * here) continue;
    vec2 d = rot(q.y * 6.28) * (p - (c + r) * G);
    float len = 0.9 + 0.9 * r.x;
    d.y += 0.16 * d.x * d.x * (r.y - 0.5);
    float e = length(vec2(max(abs(d.x) - len, 0.0), d.y));
    float bead = 0.78 + 0.22 * sin(d.x * 7.0 + r.y * 9.0);
    a = max(a, line(e, 0.24) * mix(1.0, bead, keep(0.7)));
  }
  return a;
}
void sputum(vec2 p, out vec4 A, out vec4 B) {
  float slime = fbm(rot(0.5) * p * vec2(0.012, 0.045));
  float fine = fbm(p * 0.22 + slime * 3.0);
  vec3 T = vec3(0.90, 0.945, 0.975);
  T = dye(T, vec3(0.52, 0.70, 0.88), smoothstep(0.36, 0.72, slime) * (0.42 + 0.5 * fine));
  float h = 0.3 * slime;
  const float G = 31.0;
  vec2 g = floor(p / G);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = g + vec2(i, j), r = h2(c, 71u), q = h2(c, 72u);
    if (q.x > 0.42) continue;
    vec2 d = rot(q.y * 6.28) * (p - (c + r) * G);
    float cell = disc(length(d), 6.2, 1.2);
    // The nucleus has two to four lobes strung together, no two alike.
    float n = 9.0, turn = q.x * 40.0;
    int lobes = 2 + int(q.y * 2.99);
    vec2 last = vec2(0.0);
    for (int k = 0; k < lobes; k++) {
      vec2 v = h2(c * 7.0 + float(k), 73u), at = (1.7 + 0.9 * v.x) * vec2(cos(turn), sin(turn));
      turn += 1.5 + 0.9 * v.y;
      n = min(n, length((d - at) * vec2(1.0, 0.82 + 0.3 * v.y)) - 1.35 - 0.6 * v.x);
      if (k > 0) { vec2 ab = at - last; n = min(n, length(d - last - ab * clamp(dot(d - last, ab) / dot(ab, ab), 0.0, 1.0)) - 0.7); }
      last = at;
    }
    float a = disc(n, 0.0, 0.35);
    T = dye(T, vec3(0.70, 0.83, 0.94), cell * 0.5);
    T = dye(T, vec3(0.30, 0.42, 0.72) * (0.85 + 0.3 * fine), a * 0.85);
    h += a * 0.4;
  }
  float a = rods(p, 7.0, 81u, 0.5);
  T = mix(T, vec3(0.80, 0.12, 0.30), a * 0.93);
  A = vec4(T, h + a * 0.35);
  float b = rods(p + 300.0, 9.0, 85u, 0.32);
  B = vec4(mix(vec3(1.0), vec3(0.82, 0.18, 0.34), b * 0.9), b * 0.3);
}

// ---------------------------------------------------------------- Pleurosigma angulatum
void diatom(vec2 p, out vec4 A, out vec4 B) {
  vec3 T = vec3(0.985, 0.985, 0.97);
  float h = 0.0;
  B = vec4(1.0, 1.0, 1.0, 0.0);
  const float G = 285.0, L = 131.0, W = 21.5;
  vec2 g = floor(p / G);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = g + vec2(i, j), r = h2(c, 91u), q = h2(c, 92u);
    if (q.x > 0.72 && c != vec2(0.0)) continue;
    vec2 ctr = c == vec2(0.0) ? vec2(142.0, 118.0) : (c + 0.2 + 0.6 * r) * G;
    vec2 d = rot(c == vec2(0.0) ? 0.35 : q.y * 6.28) * (p - ctr);
    float t = d.x / L;
    if (abs(t) > 1.05) continue;
    float at = min(abs(t), 1.0);
    float mid = 6.6 * sin(3.14159 * t) * (0.6 + 0.4 * at);
    float w = W * pow(max(1.0 - pow(at, 1.75), 0.0), 0.82) + 1.1;
    float s = (w - abs(d.y - mid)) * mix(1.0, 0.72, at);
    if (at >= 1.0) s = -1e3;
    float in_ = smoothstep(-max(0.3, uPx * 0.6), max(0.3, uPx * 0.6), s);
    T = dye(T, vec3(0.955, 0.93, 0.86), in_);
    T = dye(T, vec3(0.34, 0.32, 0.28), line(s - 0.7, 0.55) * 0.8);
    float raphe = d.y - mid * 1.42;
    float rib = line(raphe, 0.42) * step(0.0, s) * step(at, 0.97);
    float node = disc(length(d / vec2(2.6, 1.0)), 1.0, 0.25);
    T = dye(T, vec3(0.48, 0.44, 0.36), max(rib * 0.7, node * 0.5));
    // three sets of dot rows, 0.54 um apart
    float kf = 6.28318 / 0.54;
    float dots = (cos(d.x * kf) + cos(dot(d, vec2(0.5, 0.8660)) * kf) + cos(dot(d, vec2(-0.5, 0.8660)) * kf)) / 3.0;
    float show = uStriae * keep(0.54) * smoothstep(1.2, 3.0, s) * (1.0 - rib);
    T *= 1.0 - show * (0.30 - 0.36 * dots) * in_;
    h += in_ * (0.75 + 0.16 * dots * show) + rib * 0.4 + node * 0.4;
  }
  vec2 dg = floor(p / 62.0), dr = h2(dg, 95u);
  float speck = disc(length(p - (dg + dr) * 62.0) + 0.6 * noise(p), 0.6 + 1.7 * dr.x * dr.y, 0.3) * step(h1(dg, 96u), 0.45);
  T = dye(T, vec3(0.45, 0.42, 0.36), speck * 0.8);
  A = vec4(T, h + speck * 0.6);
}

// ---------------------------------------------------------------- stage micrometer
void ruler(vec2 p, out vec4 A, out vec4 B) {
  vec3 T = vec3(0.985, 0.988, 0.985);
  float n = clamp(floor(p.x / 10.0 + 0.5), -50.0, 50.0);
  float m = abs(n) - 10.0 * floor(abs(n) / 10.0);
  float top = m < 0.5 ? 118.0 : abs(m - 5.0) < 0.5 ? 86.0 : 60.0;
  float a = line(p.x - n * 10.0, 0.75) * step(0.0, p.y) * step(p.y, top);
  a = max(a, line(length(p - vec2(0.0, 30.0)) - 900.0, 5.0));
  vec2 dg = floor(p / 150.0), dr = h2(dg, 98u);
  float speck = disc(length(p - (dg + dr) * 150.0), 0.7 + 2.4 * dr.x * dr.y, 0.3) * step(h1(dg, 99u), 0.5);
  T *= 1.0 - 0.95 * a;
  T *= 1.0 - 0.5 * speck;
  A = vec4(T, a * 0.5 + speck * 0.5);
  B = vec4(1.0, 1.0, 1.0, 0.0);
}

void main() {
  vec2 o = (vUv - 0.5) * uSpan;
  // The tube turns the picture upside down and left to right.
  vec2 p = rot(-uAngle) * vec2(-o.x, o.y) - uStage;
  vec4 A, B;
  if (uKind == 0) onion(p, A, B);
  else if (uKind == 1) blood(p, A, B);
  else if (uKind == 2) sputum(p, A, B);
  else if (uKind == 3) diatom(p, A, B);
  else ruler(p, A, B);
  if (uCrack > 0.5) {
    float c = 1e4;
    for (int i = 0; i < 7; i++) {
      float an = float(i) / 7.0 * 6.283 + 0.4 * sin(float(i) * 9.0);
      vec2 dir = vec2(cos(an), sin(an));
      float along = dot(p, dir);
      if (along > 0.0) c = min(c, abs(dot(p, vec2(-dir.y, dir.x)) + 60.0 * (noise(vec2(along / 90.0, float(i) * 5.0)) - 0.5)));
    }
    float k = line(c, 3.0);
    A.rgb *= 1.0 - 0.85 * k;
    A.a += k * 2.0;
  }
  oA = A;
  oB = B;
}`;

export const IMAGE = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uSpan, uPx, uField, uZoom, uApparent;
uniform float uDz, uLayer, uCurv, uCone, uRes, uAberr, uChroma;
uniform float uBright, uContrast, uRing, uRelief, uDark, uWarm, uBars, uSoft, uCover;
uniform vec3 uPatch;
uniform vec2 uDir;
const int N = 44;

vec4 tapA(vec2 um, float lod) { return textureLod(uA, um / uSpan + 0.5, lod); }
vec4 tapB(vec2 um, float lod) { return textureLod(uB, um / uSpan + 0.5, lod); }
float radius(float dz) {
  float b = abs(dz) * uCone;
  return min(sqrt(0.10 * uRes * uRes + b * b + uAberr * uAberr), uSpan * 0.4);
}
/** White as the eye sees it by daylight. */
const vec3 DAY = vec3(1.0, 0.988, 0.952);
float dither() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }
/** Specks on the eyepiece. They stay while the slide moves. */
float dust(vec2 q) {
  const vec4 D[7] = vec4[7](vec4(0.46, -0.31, 0.016, 0.07), vec4(-0.58, 0.20, 0.024, 0.045), vec4(0.13, 0.66, 0.012, 0.08), vec4(-0.22, -0.60, 0.030, 0.04), vec4(0.71, 0.24, 0.013, 0.06), vec4(-0.38, 0.55, 0.009, 0.09), vec4(0.06, -0.24, 0.036, 0.022));
  float a = 1.0;
  for (int i = 0; i < 7; i++) {
    float d = length((q - D[i].xy) * vec2(1.0, 0.86 + 0.05 * float(i))) / D[i].z;
    a *= 1.0 - D[i].w * (smoothstep(1.15, 0.75, d) - 0.55 * smoothstep(0.75, 0.1, d));
  }
  return a;
}
float lodFor(float r) { return max(0.0, log2(r * 1.8 / sqrt(float(N)) / uPx)); }

void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float edge = length(q) / uApparent;
  float aa = fwidth(edge) * 1.2;
  vec3 haze = textureLod(uA, vec2(0.5), 12.0).rgb;
  vec3 lamp = uWarm > 0.0 ? mix(DAY, vec3(1.0, 0.905, 0.715), uWarm) : mix(DAY, vec3(0.86, 0.94, 1.04), -uWarm * 1.6);
  // The simple eye lens leaves a thin blue rim around the field stop.
  vec3 stop = 1.0 - smoothstep(vec3(0.996 - aa), vec3(1.0 + aa * 0.5), edge * vec3(1.0006, 1.0002, 0.9994));
  // Beyond it, a breath of light on the blackened wall.
  vec3 wall = haze * lamp * vec3(1.0, 0.8, 0.6) * uBright * (1.0 - uDark) * (1.0 - uCover) * 0.055 * exp(-max(edge - 1.0, 0.0) * 13.0);
  if (stop.b <= 0.0) { o = vec4(wall + dither(), 1.0); return; }

  vec2 um = q / uApparent * uField * 0.5 / uZoom;
  vec2 f = um / (uField * 0.5);
  float r2 = dot(f, f), dzA = uDz + uCurv * r2;
  // Towards the edge an achromat draws blue a trace smaller.
  vec2 umb = um * (1.0 - 0.0032 * r2);
  float dzB = dzA - uLayer;
  float rA = radius(dzA), rB = radius(dzB), rAb = radius(dzA + uChroma), rBb = radius(dzB + uChroma);
  float lA = lodFor(rA), lB = lodFor(rB), lAb = lodFor(rAb), lBb = lodFor(rBb);
  vec4 a = vec4(0.0), b = vec4(0.0);
  for (int i = 0; i < N; i++) {
    float t = sqrt((float(i) + 0.5) / float(N)), an = 2.399963 * float(i);
    vec2 d = t * vec2(cos(an), sin(an));
    vec4 s = tapA(um + d * rA, lA);
    a.rga += s.rga; a.b += tapA(umb + d * rAb, lAb).b;
    s = tapB(um + d * rB, lB);
    b.rga += s.rga; b.b += tapB(umb + d * rBb, lBb).b;
  }
  a /= float(N); b /= float(N);
  vec3 col = a.rgb * b.rgb;

  // First diffraction ring, and the local slopes that slanting light turns into relief.
  float rr = rA + 0.95 * uRes, lr = max(0.0, log2(rr * 0.75 / uPx));
  vec4 ring = vec4(0.0); float busy = 0.0; vec2 slope = vec2(0.0);
  for (int i = 0; i < 10; i++) {
    float an = 0.628318 * float(i);
    vec2 d = vec2(cos(an), sin(an));
    vec4 s = tapA(um + d * rr, lr);
    ring += s; slope += d * s.a;
    busy += abs(s.a - a.a) + 1.4 * abs(dot(s.rgb - a.rgb, vec3(0.333)));
  }
  ring /= 10.0; busy /= 10.0; slope /= 5.0;
  float thick = a.a - ring.a;
  col += uRing * 1.15 * (col - ring.rgb * b.rgb);
  col *= 1.0 - clamp(uRing * 0.9 * thick, -0.5, 0.6);
  // A little out of focus, clear edges gain a bright or dark line, depending on which way.
  col *= 1.0 + clamp(thick * 1.5 * dzA / (abs(dzA) + uSoft) * smoothstep(0.0, uSoft, abs(dzA)), -0.35, 0.45);
  col *= 1.0 + clamp(dot(slope, uDir) * uRelief * 2.1, -0.75, 0.9);

  col = mix(haze * 0.55 + 0.42, col, uContrast);
  vec3 scattered = vec3(0.86, 0.93, 1.0) * clamp(busy * 2.6, 0.0, 1.5) * (0.55 + 0.6 * a.rgb);
  col = mix(col, scattered, uDark);

  // Light from the mirror: an even disc, if it is centred. Tilted away, it leaves one side in the dark.
  float lit = 1.0 - smoothstep(uPatch.z * 0.72, uPatch.z * 1.35, length(f - uPatch.xy));
  float off = length(uPatch.xy);
  if (off > 0.0) lit *= mix(1.0, smoothstep(-1.25, 0.6, dot(f, uPatch.xy) / off), min(1.0, off / 1.1));
  vec2 w = abs(f - vec2(0.12, -0.08));
  lit *= 1.0 - uBars * max(smoothstep(0.13, 0.04, w.x), smoothstep(0.12, 0.035, abs(w.y - 0.36)));
  // Brightest in the middle, and a little more so towards the sky.
  lit *= (1.0 - 0.09 * r2 - 0.10 * r2 * r2) * (1.0 + 0.028 * dot(f, vec2(-0.5, 0.85)));
  // Uncoated lenses spread a trace of all light over everything.
  col = mix(col, haze, 0.05 * (1.0 - uDark));
  col *= lamp * uBright * lit * dust(q / uZoom);
  col *= 1.0 - uCover;
  o = vec4(clamp(col, 0.0, 1.0) * stop + wall * (1.0 - stop) + dither(), 1.0);
}`;
