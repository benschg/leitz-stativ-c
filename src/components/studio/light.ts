import { WINDOW } from "./room";
import { IGN, LINEAR_DEPTH, PACKING } from "./glsl";

const n = (v: number) => v.toFixed(4);

/**
 * Light as every surface receives it. Uniforms come from Film.
 *
 * daylight   through sixteen patches of the window, each with its own shadow map
 * roomLight  from walls, ceiling and desk
 * aim        whether a reflection points at the window, which others may block
 * mirrored   neighbouring parts, found by following the reflected ray through the last picture
 */
export const LIGHT = /* glsl */ `
uniform highp sampler3D tGrain;
uniform sampler2D tOcclusion, tDepth, tLast, tMirror;
uniform highp sampler2DShadow tSun;
uniform mat4 uSun[16];
uniform vec4 uSunDir[16];
uniform mat4 uLens, uToLast, uMirror;
uniform vec2 uPixel, uClip;
uniform float uSeed;
uniform int uMarch;
${LINEAR_DEPTH}
${IGN}
${PACKING}

/** x: daylight falling on the surface. y: how much of the window it can see. */
vec2 daylight(vec3 p, vec3 n) {
  float lit = 0.0, seen = 0.0, all = 0.0, texel = 6.4 / float(textureSize(tSun, 0).x);
  float spin = ign(gl_FragCoord.xy + 2.3 * uSeed) * 6.2832;
  for (int i = 0; i < 16; i++) {
    vec4 s = uSunDir[i];
    float c = dot(n, s.xyz), a = spin + 2.4 * float(i);
    vec3 q = (uSun[i] * vec4(p + n * (0.3 + 0.9 * (1.0 - abs(c))), 1.0)).xyz;
    vec2 at_ = q.xy + vec2(cos(a), sin(a)) * texel;
    // Beyond the lit space nothing stands in the way.
    float v = max(at_.x, at_.y) < 0.998 && min(at_.x, at_.y) > 0.002 ? textureLod(tSun, vec3((at_ + vec2(i & 3, i >> 2)) * 0.25, q.z - 0.0004), 0.0) : 1.0;
    lit += max(c, 0.0) * s.w * v; seen += s.w * v; all += s.w;
  }
  return vec2(lit / 16.0, seen / all);
}

vec3 roomLight(vec3 n) {
  vec3 s = n * n;
  return 3.14159 * (s.y * (n.y > 0.0 ? vec3(0.62, 0.60, 0.55) : vec3(0.27, 0.27, 0.22))
    + s.z * (n.z > 0.0 ? vec3(0.46, 0.42, 0.35) : vec3(0.30, 0.30, 0.29)) + s.x * vec3(0.34, 0.325, 0.295));
}

float aim(vec3 r, float rough) {
  if (r.z > -0.04) return 0.0;
  vec2 w = r.xy * (${n(WINDOW.z)} / r.z);
  vec2 d = max(abs(w - vec2(${n((WINDOW.x0 + WINDOW.x1) / 2)}, 0.34)) - vec2(${n((WINDOW.x1 - WINDOW.x0) / 2)}, 1.06), 0.0);
  return 1.0 - smoothstep(0.0, 0.3 + 1.6 * rough, length(d));
}

/** How far away the last thing found by mirrored() was. */
float mirroredAt = 0.0;
vec4 mirrored(vec3 p, vec3 n, vec3 r, float rough) {
  float hit = -1.0, before = 0.0, j = ign(gl_FragCoord.xy + 7.13 * uSeed);
  p += n * 0.25;
  for (int i = 0; i < uMarch; i++) {
    float u = (float(i) + j) / float(uMarch), t = 0.7 + 260.0 * u * u;
    vec3 q = p + r * t;
    if (q.z > -uClip.x) break;
    vec4 c = uLens * vec4(q, 1.0);
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float gap = -q.z - distanceOf(textureLod(tDepth, uv, 0.0).r);
    if (gap > 0.12 && gap < 4.0 + 0.4 * t) {
      float a = before, b = t;
      for (int k = 0; k < 5; k++) {
        float m = 0.5 * (a + b);
        vec3 h = p + r * m;
        vec4 e = uLens * vec4(h, 1.0);
        if (-h.z - distanceOf(textureLod(tDepth, e.xy / e.w * 0.5 + 0.5, 0.0).r) > 0.0) b = m; else a = m;
      }
      hit = b;
      break;
    }
    before = t;
  }
  if (hit < 0.0) return vec4(0.0);
  mirroredAt = hit;
  vec3 q = p + r * hit;
  vec4 c = uToLast * vec4(q, 1.0);
  vec2 uv = c.xy / c.w * 0.5 + 0.5;
  vec2 rim = smoothstep(vec2(0.0), vec2(0.05), uv) * smoothstep(vec2(0.0), vec2(0.05), 1.0 - uv);
  float spread = rough * rough * hit / -q.z / uPixel.y * 1.6;
  vec3 seen = unpack(textureLod(tLast, uv, clamp(log2(1.0 + spread), 0.0, 6.0)).rgb);
  // Rays that come back towards the viewer meet sides this picture does not show.
  return vec4(seen, rim.x * rim.y * (1.0 - smoothstep(0.1, 0.7, r.z)));
}
`;
