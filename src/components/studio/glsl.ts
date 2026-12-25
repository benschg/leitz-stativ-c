/** Shader pieces used in more than one place. */

export const FULLSCREEN = /* glsl */ `varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Even, fine-grained noise on the pixel grid (Jimenez 2014). */
export const IGN = /* glsl */ `float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

/** Needs uniform vec2 uClip (near, far). Gives the distance along the view axis in mm. */
export const LINEAR_DEPTH = /* glsl */ `
float distanceOf(float depth) { float z = depth * 2.0 - 1.0; return 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x)); }`;

/**
 * Pictures are averaged in a compressed form. Otherwise a single glint, fifty times brighter
 * than its surroundings, would leave a hard staircase along every edge it touches.
 */
export const PACKING = /* glsl */ `
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 pack(vec3 c) { return c / (1.0 + luma(c)); }
vec3 unpack(vec3 c) { return c / max(1.0 - luma(c), 0.008); }`;

/** The seamless surface behind and under the model: brightest behind it, falling off towards the edges. */
export const BACKDROP_GLSL = /* glsl */ `
uniform vec3 uBack;
uniform float uAspect;
vec3 backdrop(vec2 uv) {
  float r = length((uv - vec2(0.5, 0.55)) * vec2(mix(uAspect, 1.0, 0.45), 1.05));
  return uBack * mix(1.12, 0.66, smoothstep(0.08, 0.98, r));
}`;

/**
 * Is the cut inside solid material here? Every solid behind the cut is entered through a front and
 * left through a back. One more back than fronts means that the cut runs through it. This holds
 * even where solids touch or overlap, as screws in castings do.
 */
export const COUNT_FRAG = /* glsl */ `
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(gl_FrontFacing ? -1.0 : 1.0);
}`;
export const INSIDE = /* glsl */ `
uniform sampler2D tCount;
uniform float uCounted;
bool misplaced() { return uCounted > 0.5 && gl_FrontFacing == (texelFetch(tCount, ivec2(gl_FragCoord.xy), 0).r > 0.5); }`;

/**
 * What one sees where a solid is cut open is the inside of its far wall. That decides which of
 * several nested solids is shown, but the metal starts at the cut. This moves the depth there.
 * The outline marks such places with ID_CUT.
 */
export const ID = { ground: 0.25, cut: 0.75, model: 1 } as const;
export const TO_CUT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tRaw, tNormal;
uniform vec4 uCutPlane;
uniform vec2 uTan, uLensZ;
void main() {
  gl_FragDepth = texture2D(tRaw, vUv).r;
  float id = texture2D(tNormal, vUv).w;
  if (id > 0.6 && id < 0.9) {
    vec3 ray = vec3((vUv * 2.0 - 1.0) * uTan, -1.0);
    float t = -uCutPlane.w / dot(uCutPlane.xyz, ray);
    if (t > 0.0) gl_FragDepth = min(gl_FragDepth, (uLensZ.x * -t + uLensZ.y) / t * 0.5 + 0.5);
  }
  gl_FragColor = vec4(1.0);
}`;
